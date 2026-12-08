import fs from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { deleteMetaValue, getMetaValue, setMetaValue } from './metaKeyValueStore'

const metaDirectory = `.data/meta-kv-test-${Date.now()}`

const runtimeConfig = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
mockNuxtImport('useRuntimeConfig', () => () => runtimeConfig.value)

describe('metaKeyValueStore', () => {
  beforeEach(() => {
    runtimeConfig.value = { metaKvDir: metaDirectory }
  })

  afterEach(async () => {
    await fs.rm(path.join(process.cwd(), metaDirectory), { recursive: true, force: true })
  })

  it('returns undefined when the file or key does not exist', async () => {
    expect(await getMetaValue('a')).toBeUndefined()
    await setMetaValue('b', 1)
    expect(await getMetaValue('a')).toBeUndefined()
  })

  it('stores values as strings, overwrites and deletes', async () => {
    await setMetaValue('mergeSpec.last.858', 123)
    await setMetaValue('other', 'x')
    await setMetaValue('mergeSpec.last.858', 456)

    expect(await getMetaValue('mergeSpec.last.858')).toBe('456')
    expect(await getMetaValue('other')).toBe('x')

    await deleteMetaValue('other')
    expect(await getMetaValue('other')).toBeUndefined()
    await deleteMetaValue('missing')
  })

  it('fails with 500 when the file is corrupt', async () => {
    const dir = path.join(process.cwd(), metaDirectory)
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, 'meta-kv.json'), '{not json', 'utf8')

    await expect(getMetaValue('a')).rejects.toMatchObject({ statusCode: 500 })
  })
})
