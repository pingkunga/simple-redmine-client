import { describe, expect, it, vi, beforeEach } from 'vitest'
import fs from 'fs'
import {
  assertProjectSupported,
  assertTrackerSupported,
  assertGitLabProjectSupported,
  resolveTrackerType,
  resolveTargetTrackerId,
} from './projectConfig'

vi.mock('fs', () => ({
  default: { readFileSync: vi.fn(), existsSync: vi.fn() },
}))

const files = (map: Record<string, unknown>) => {
  vi.mocked(fs.existsSync).mockImplementation((p) => Object.keys(map).some(name => String(p).endsWith(name)))
  vi.mocked(fs.readFileSync).mockImplementation((p) => {
    const name = Object.keys(map).find(n => String(p).endsWith(n))
    if (!name) throw new Error('ENOENT')
    return typeof map[name] === 'string' ? (map[name] as string) : JSON.stringify(map[name])
  })
}

describe('allowlist assertions (fail-closed)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  const cases = [
    { kind: 'project', file: 'SupportProject.json', assert: assertProjectSupported },
    { kind: 'tracker', file: 'SupportTracker.json', assert: assertTrackerSupported },
    { kind: 'gitlab project', file: 'SupportGitLabProject.json', assert: assertGitLabProjectSupported },
  ]

  for (const { kind, file, assert } of cases) {
    describe(kind, () => {
      it('passes for an id in the allowlist (number or numeric string)', () => {
        files({ [file]: [{ id: 5, name: 'A' }] })
        expect(() => assert(5)).not.toThrow()
        expect(() => assert('5')).not.toThrow()
      })

      it('throws for an id not in the allowlist', () => {
        files({ [file]: [{ id: 5, name: 'A' }] })
        expect(() => assert(6)).toThrow(/not in the supported list/)
        expect(() => assert('abc')).toThrow(/not in the supported list/)
        expect(() => assert(undefined)).toThrow(/not in the supported list/)
      })

      it('throws when the allowlist is empty', () => {
        files({ [file]: [] })
        expect(() => assert(5)).toThrow(/empty or unreadable/)
      })

      it('throws when the config file is missing or unreadable', () => {
        files({})
        expect(() => assert(5)).toThrow(/empty or unreadable/)
      })

      it('throws when the config file is invalid JSON', () => {
        files({ [file]: '{not json' })
        expect(() => assert(5)).toThrow(/empty or unreadable/)
      })
    })
  }
})

describe('resolveTrackerType / resolveTargetTrackerId', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  const trackers = [
    { id: 11, name: 'Program Spec', targetTrackerId: 11 },
    { id: 1101, name: 'Program Spec (For Merge)', targetTrackerId: 11, template: 'M.textile' },
    { id: 401, name: 'Change Request (For CI/CD)', targetTrackerId: 4 },
    { id: 8, name: 'Defect' },
  ]

  it('maps a type id to its configured Redmine tracker id', () => {
    files({ 'SupportTracker.json': trackers })
    expect(resolveTargetTrackerId(1101)).toBe(11)
    expect(resolveTargetTrackerId(401)).toBe(4)
    expect(resolveTargetTrackerId(11)).toBe(11)
  })

  it('returns the entry so callers can read per-type overrides', () => {
    files({ 'SupportTracker.json': trackers })
    expect(resolveTrackerType(1101).entry?.template).toBe('M.textile')
  })

  it('falls back to the id itself when targetTrackerId is missing or the id is unknown', () => {
    files({ 'SupportTracker.json': trackers })
    expect(resolveTargetTrackerId(8)).toBe(8)
    expect(resolveTargetTrackerId(99)).toBe(99)
    expect(resolveTrackerType(99).entry).toBeUndefined()
  })

  it('falls back to the id itself when the config is unreadable', () => {
    files({})
    expect(resolveTargetTrackerId(1101)).toBe(1101)
  })

  it('ignores an invalid targetTrackerId', () => {
    files({ 'SupportTracker.json': [{ id: 5, name: 'X', targetTrackerId: 'abc' }, { id: 6, name: 'Y', targetTrackerId: 0 }] })
    expect(resolveTargetTrackerId(5)).toBe(5)
    expect(resolveTargetTrackerId(6)).toBe(6)
  })
})
