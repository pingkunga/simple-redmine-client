import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  createMergeSpecsForVersions,
  lastIssueKey,
  readMergeSpecParameters,
  versionIssueKey,
  type MergeSpecDeps,
} from './mergeSpecService'

const params = {
  assignTo: { id: 7, name: 'A', projectId: 858, memberType: 'user', membershipid: '1' },
  subject: 'Merge',
}

const version = (id: number, name: string, projectid = 858) => ({ id, name, projectid, projectname: 'P' }) as any

const makeDeps = (overrides: Partial<MergeSpecDeps> = {}) => {
  const store = new Map<string, string>()
  let nextId = 100
  const deps: MergeSpecDeps = {
    getValue: async k => store.get(k),
    setValue: async (k, v) => { store.set(k, String(v)) },
    createIssue: vi.fn(async () => nextId++),
    relate: vi.fn(async () => {}),
    ...overrides,
  }
  return { deps, store }
}

describe('createMergeSpecsForVersions', () => {
  it('creates a type 1101 issue for the version without relating on the first round', async () => {
    const { deps, store } = makeDeps()
    const [r] = await createMergeSpecsForVersions([version(1, '8.9.1.0')], params, deps)

    expect(r).toMatchObject({ status: 'created', issueId: '100', relationStatus: 'none' })
    expect(deps.relate).not.toHaveBeenCalled()
    expect(deps.createIssue).toHaveBeenCalledWith(expect.objectContaining({
      tracker_id: 1101, subject: 'Merge', project: { id: 858, name: 'P' },
    }))
    expect(store.get(lastIssueKey(858))).toBe('100')
    expect(store.get(versionIssueKey(1))).toBe('100')
  })

  it('relates the new issue to the previous round and moves the "last" pointer', async () => {
    const { deps, store } = makeDeps()
    await createMergeSpecsForVersions([version(1, '8.9.1.0')], params, deps)
    const [r] = await createMergeSpecsForVersions([version(2, '8.9.2.0')], params, deps)

    expect(r).toMatchObject({ status: 'created', issueId: '101', relatedTo: '100', relationStatus: 'linked' })
    expect(deps.relate).toHaveBeenCalledWith('101', '100')
    expect(store.get(lastIssueKey(858))).toBe('101')
  })

  it('skips a version that already has a Merge issue', async () => {
    const { deps } = makeDeps()
    await createMergeSpecsForVersions([version(1, '8.9.1.0')], params, deps)
    const [r] = await createMergeSpecsForVersions([version(1, '8.9.1.0')], params, deps)

    expect(r).toMatchObject({ status: 'skipped', issueId: '100' })
    expect(deps.createIssue).toHaveBeenCalledTimes(1)
  })

  it('keeps the new id when relating fails and reports it', async () => {
    const { deps, store } = makeDeps()
    await createMergeSpecsForVersions([version(1, '8.9.1.0')], params, deps)
    deps.relate = vi.fn(async () => { throw new Error('403') })
    const [r] = await createMergeSpecsForVersions([version(2, '8.9.2.0')], params, deps)

    expect(r).toMatchObject({ status: 'created', issueId: '101', relationStatus: 'error' })
    expect(r?.message).toContain('#100')
    expect(store.get(lastIssueKey(858))).toBe('101')
  })

  it('stores nothing when the issue cannot be created', async () => {
    const { deps, store } = makeDeps({ createIssue: vi.fn(async () => { throw new Error('boom') }) })
    const [r] = await createMergeSpecsForVersions([version(1, '8.9.1.0')], params, deps)

    expect(r).toMatchObject({ status: 'error', message: 'boom' })
    expect(store.size).toBe(0)
  })

  it('chains several versions of one run in order and keeps projects separate', async () => {
    const { deps } = makeDeps()
    const results = await createMergeSpecsForVersions(
      [version(1, 'a'), version(2, 'b'), version(3, 'c', 999)], params, deps)

    expect(results.map(r => r.relatedTo)).toEqual([undefined, '100', undefined])
  })
})

describe('readMergeSpecParameters', () => {
  const withFile = (content?: unknown) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'merge-params-'))
    if (content !== undefined) {
      const dir = path.join(root, 'public', 'IssueTemplate', 'DevTracker')
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'merge_parameters.json'), JSON.stringify(content))
    }
    return root
  }

  it('reads assignee and subject', () => {
    expect(readMergeSpecParameters(withFile(params))).toEqual(params)
  })

  it('fails clearly when the file is missing or the assignee is unset', () => {
    expect(() => readMergeSpecParameters(withFile())).toThrow(/not found/)
    expect(() => readMergeSpecParameters(withFile({ assignTo: { id: 0 } }))).toThrow(/assignTo\.id/)
  })
})
