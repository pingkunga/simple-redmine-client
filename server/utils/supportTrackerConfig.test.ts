import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { pickTemplateFiles, renderDevTrackerPayload } from './devTrackerTemplateMapper'

// Guards the real public/Config/SupportTracker.json against typos (e.g. a wrong targetTrackerId).
const root = process.cwd()
const trackers: Array<{ id: number; name: string; targetTrackerId?: number; template?: string; payload?: string }> =
  JSON.parse(fs.readFileSync(path.join(root, 'public', 'Config', 'SupportTracker.json'), 'utf-8'))

describe('SupportTracker.json', () => {
  it('has unique integer type ids', () => {
    const ids = trackers.map(t => t.id)
    expect(ids.every(Number.isInteger)).toBe(true)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has an integer targetTrackerId on every entry', () => {
    for (const t of trackers) expect(Number.isInteger(t.targetTrackerId), `${t.name} (${t.id})`).toBe(true)
  })

  it('points template/payload overrides at files that exist', () => {
    const dir = path.join(root, 'public', 'IssueTemplate', 'DevTracker')
    for (const t of trackers) {
      const files = pickTemplateFiles(t, { template: 'x.textile', payload: 'x.json' })
      if (t.template) expect(fs.existsSync(path.join(dir, files.template)), `${t.name}: ${files.template}`).toBe(true)
      if (t.payload) expect(fs.existsSync(path.join(dir, files.payload)), `${t.name}: ${files.payload}`).toBe(true)
    }
  })

  it('renders every dev payload with the real Redmine tracker id and no leftover tokens', async () => {
    const defaults: Record<number, string> = {
      11: 'TemplateReq_ProgramSpec.json', 8: 'TemplateReq_Defect.json', 14: 'TemplateReq_Feature.json', 4: 'TemplateReq_ChangeRequest.json',
    }
    for (const t of trackers.filter(x => x.targetTrackerId !== undefined && defaults[x.targetTrackerId])) {
      const { payload } = pickTemplateFiles(t, { template: 'x.textile', payload: defaults[t.targetTrackerId!]! })
      const body = await renderDevTrackerPayload(payload, {
        '[BNZPROJECTID]': '1', '[BNZTRACKERID]': String(t.targetTrackerId), '[BNZASSIGNEDTOID]': '2',
        '[BNZFIXEDVERSIONID]': '3', '[BNZTARGETVERSION]': 'v9.9', '[BNZSUBJECT]': 's', '[BNZDESCRIPTION]': 'd',
        '[BNZSTARTDATE]': '2026-01-01', '[BNZDUEDATE]': '2026-01-01', '[BNZIMPACTNOTE]': 'n',
      })
      expect(body.issue.tracker_id, `${t.name} (${t.id})`).toBe(t.targetTrackerId)
      expect(JSON.stringify(body)).not.toContain('[BNZ')
      if (t.id === 1101) expect(body.issue.subject, 'Merge subject has the version name').toContain('v9.9')
    }
  })
})
