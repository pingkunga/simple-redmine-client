import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { resolveTemplatePath, isSafeLayoutName } from './templatePaths'

const root = path.resolve('/tmp/IssueTemplate')

describe('resolveTemplatePath', () => {
  it('accepts normal template files', () => {
    expect(resolveTemplatePath('DevTracker/FeatureTemplate.textile', root)).toBe(path.join(root, 'DevTracker', 'FeatureTemplate.textile'))
    expect(resolveTemplatePath('buildinvset/Default/build_parameters.json', root)).not.toBeNull()
  })
  it.each(['../x.json', 'a/../../x.json', '/etc/x.json', 'C:\\x.json', 'a\\..\\..\\x.json', 'a//b.json', '', 'a/b.txt', '.env', 'a/b.json\0'])(
    'rejects %j', (p) => expect(resolveTemplatePath(p, root)).toBeNull())
  it('rejects non-strings', () => expect(resolveTemplatePath(undefined, root)).toBeNull())
})

describe('isSafeLayoutName', () => {
  it('accepts plain names', () => { expect(isSafeLayoutName('Default')).toBe(true); expect(isSafeLayoutName('AAAA_1')).toBe(true) })
  it.each(['..', '../x', 'a/b', 'a\\b', '', '.hidden', 'a..b', 42, null])('rejects %j', (v) => expect(isSafeLayoutName(v)).toBe(false))
})
