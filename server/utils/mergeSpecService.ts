import fs from 'node:fs'
import path from 'node:path'
import axios from 'axios'
import type { DevTrackerRequest } from '~~/shared/types/DevTracker'
import type { ProjectMemberShip } from '~~/shared/types/Project'
import type { Version } from '~~/shared/types/Version'
import { getMetaValue, setMetaValue } from './metaKeyValueStore'

/** SupportTracker.json type id of "Program Spec (For Merge)" (real Redmine tracker 11). */
export const MERGE_SPEC_TYPE_ID = 1101

export const lastIssueKey = (projectId: number | string) => `mergeSpec.last.${projectId}`
export const versionIssueKey = (versionId: number | string) => `mergeSpec.version.${versionId}`

export interface MergeSpecParameters {
  assignTo: ProjectMemberShip
  subject: string
}

export interface MergeSpecDeps {
  getValue: (key: string) => Promise<string | undefined>
  setValue: (key: string, value: string | number) => Promise<void>
  createIssue: (request: DevTrackerRequest) => Promise<number | string>
  relate: (newIssueId: number | string, previousIssueId: number | string) => Promise<void>
}

export interface MergeSpecResult {
  version: string
  status: 'created' | 'skipped' | 'error'
  issueId?: string
  relatedTo?: string
  relationStatus?: 'linked' | 'none' | 'error'
  message?: string
}

export const defaultMergeSpecDeps = (): Pick<MergeSpecDeps, 'getValue' | 'setValue'> => ({
  getValue: getMetaValue,
  setValue: setMetaValue,
})

/** Reads public/IssueTemplate/DevTracker/merge_parameters.json (assignee + subject for the weekly Merge issue). */
export const readMergeSpecParameters = (root = process.cwd()): MergeSpecParameters => {
  const rel = 'public/IssueTemplate/DevTracker/merge_parameters.json'
  const filePath = path.join(root, rel)
  if (!fs.existsSync(filePath)) {
    throw new Error(`Merge parameters not found in /${rel}`)
  }

  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<MergeSpecParameters>
  if (!parsed.assignTo || !Number.isInteger(parsed.assignTo.id) || parsed.assignTo.id <= 0) {
    throw new Error(`assignTo.id must be set in /${rel}`)
  }
  return { assignTo: parsed.assignTo, subject: parsed.subject ?? '' }
}

/**
 * Creates one Merge issue per version, one at a time (so "previous" for the next version is the one just created),
 * links it "relates" to the previously stored issue of the same project, then stores the new id for the next round.
 */
export const createMergeSpecsForVersions = async (
  versions: Version[],
  params: MergeSpecParameters,
  deps: MergeSpecDeps,
): Promise<MergeSpecResult[]> => {
  const results: MergeSpecResult[] = []

  for (const version of versions) {
    try {
      const existing = await deps.getValue(versionIssueKey(version.id))
      if (existing) {
        results.push({ version: version.name, status: 'skipped', issueId: existing, message: 'Merge issue already created for this version' })
        continue
      }

      const previousId = await deps.getValue(lastIssueKey(version.projectid))

      const issueId = await deps.createIssue({
        tracker_id: MERGE_SPEC_TYPE_ID,
        project: { id: version.projectid, name: version.projectname } as DevTrackerRequest['project'],
        assignTo: params.assignTo,
        targetVerion: version,
        subject: params.subject,
      })
      const newId = String(issueId)

      // Persist first: the issue exists in Redmine even if the relation below fails.
      await deps.setValue(versionIssueKey(version.id), newId)
      await deps.setValue(lastIssueKey(version.projectid), newId)

      const result: MergeSpecResult = { version: version.name, status: 'created', issueId: newId, relationStatus: 'none' }
      if (previousId) {
        result.relatedTo = previousId
        try {
          await deps.relate(newId, previousId)
          result.relationStatus = 'linked'
        } catch (error) {
          result.relationStatus = 'error'
          result.message = `Created #${newId} but could not relate to #${previousId}: ${(error as Error).message}`
        }
      }
      results.push(result)
    } catch (error) {
      results.push({ version: version.name, status: 'error', message: (error as Error).message })
    }
  }

  return results
}

/** Redmine "Related to" (relation_type "relates") from the new issue to the previous one. */
export const relateRedmineIssues = async (
  redmineUrl: string,
  headers: Record<string, string>,
  newIssueId: number | string,
  previousIssueId: number | string,
) => {
  await axios.post(
    `${redmineUrl}/issues/${newIssueId}/relations.json`,
    { relation: { issue_to_id: Number(previousIssueId), relation_type: 'relates' } },
    { headers },
  )
}
