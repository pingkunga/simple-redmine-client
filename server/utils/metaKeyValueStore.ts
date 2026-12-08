import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

// General purpose key-value store for small app metadata Redmine has no field for
// (e.g. "the Redmine id created last week"). One JSON file in metaKvDir (default ./data/config).
const fileName = 'meta-kv.json'

export interface MetaEntry {
  value: string
  updatedAt: string
}

export type MetaMap = Record<string, MetaEntry>

const getFilePath = () => {
  const config = useRuntimeConfig()
  return path.join(process.cwd(), config.metaKvDir, fileName)
}

const readMap = async (): Promise<MetaMap> => {
  try {
    const parsed = JSON.parse(await fs.readFile(getFilePath(), 'utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return {}
    }

    throw createError({
      statusCode: 500,
      statusMessage: 'Unable to read meta key-value data'
    })
  }
}

const writeMap = async (map: MetaMap) => {
  const filePath = getFilePath()
  const tempFilePath = `${filePath}.${randomUUID()}.tmp`

  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(tempFilePath, JSON.stringify(map, null, 2), 'utf8')

  try {
    await fs.rename(tempFilePath, filePath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw error
    }

    await fs.rm(filePath, { force: true })
    await fs.rename(tempFilePath, filePath)
  }
}

export const getMetaValue = async (key: string): Promise<string | undefined> => {
  const map = await readMap()
  return map[key]?.value
}

export const setMetaValue = async (key: string, value: string | number) => {
  const map = await readMap()
  map[key] = { value: String(value), updatedAt: new Date().toISOString() }
  await writeMap(map)
}

export const deleteMetaValue = async (key: string) => {
  const map = await readMap()
  if (!(key in map)) return

  delete map[key]
  await writeMap(map)
}
