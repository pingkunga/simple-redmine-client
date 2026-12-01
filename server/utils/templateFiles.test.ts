import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { listTemplates, readTemplate, writeTemplate, listHistory, readHistory } from './templateFiles'
import { validateTemplate } from './templateValidate'

let root: string, hist: string
beforeEach(async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'tpl-'))
  root = path.join(base, 'IssueTemplate'); hist = path.join(base, 'hist')
  await fs.mkdir(path.join(root, 'DevTracker'), { recursive: true })
  await fs.writeFile(path.join(root, 'DevTracker', 'A.textile'), 'h2. one')
  await fs.writeFile(path.join(root, 'DevTracker', 'a.json'), '{"x": [BNZPROJECTID]}')
  await fs.writeFile(path.join(root, 'note.txt'), 'ignored')
})
afterEach(async () => { await fs.rm(path.dirname(root), { recursive: true, force: true }) })

describe('templateFiles', () => {
  it('lists only template files', async () => {
    expect((await listTemplates(root)).map(f => f.path).sort()).toEqual(['DevTracker/A.textile', 'DevTracker/a.json'])
  })
  it('refuses traversal on read', async () => {
    expect(await readTemplate('../x.json', root)).toBeNull()
  })
  it('backs up then overwrites', async () => {
    const r = await writeTemplate('DevTracker/A.textile', 'h2. two', root, hist)
    expect(r?.backup).toBeTruthy()
    expect(await readTemplate('DevTracker/A.textile', root)).toBe('h2. two')
    const versions = await listHistory('DevTracker/A.textile', root, hist)
    expect(await readHistory('DevTracker/A.textile', versions[0]!, root, hist)).toBe('h2. one')
  })
  it('does not create new files', async () => {
    await expect(writeTemplate('DevTracker/new.json', '{}', root, hist)).rejects.toMatchObject({ code: 'ENOENT' })
  })
  it('rejects bad history version names', async () => {
    expect(await readHistory('DevTracker/A.textile', '../../x.json', root, hist)).toBeNull()
  })
})

describe('validateTemplate', () => {
  it('accepts bare and quoted placeholders', () => {
    const v = validateTemplate('a.json', '{"id": [BNZPROJECTID], "s": "[BNZSUBJECT]"}')
    expect(v.ok).toBe(true)
    expect(v.placeholders).toEqual(['[BNZPROJECTID]', '[BNZSUBJECT]'])
  })
  it('rejects broken JSON', () => expect(validateTemplate('a.json', '{"a": }').ok).toBe(false))
  it('warns on suspicious placeholders', () => {
    expect(validateTemplate('a.textile', 'x [bnzsubject] y').warnings).toHaveLength(1)
  })
  it('adds textile lint findings as warnings, never errors', () => {
    const v = validateTemplate('a.textile', 'h2.Bad\n|a|b')
    expect(v.ok).toBe(true)
    expect(v.warnings).toEqual(['Line 1: Heading needs a space after "hN."', 'Line 2: Table row is not closed with "|"'])
  })
  it('does not parse textile as JSON', () => expect(validateTemplate('a.textile', '{{toc}}').ok).toBe(true))
  it('rejects oversize', () => expect(validateTemplate('a.textile', 'x'.repeat(300 * 1024)).ok).toBe(false))
})
