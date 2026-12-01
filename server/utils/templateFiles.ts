import fs from 'node:fs/promises'
import path from 'node:path'
import { getTemplateRoot, resolveTemplatePath, TEMPLATE_EXTENSIONS } from './templatePaths'

const getHistoryRoot = () => path.join(process.cwd(), 'data', 'template-history')

export interface TemplateEntry { path: string; size: number; modified: string }

const walk = async (dir: string, root: string, out: TemplateEntry[]) => {
  for (const d of await fs.readdir(dir, { withFileTypes: true })) {
    const abs = path.join(dir, d.name)
    if (d.isDirectory()) await walk(abs, root, out)
    else if ((TEMPLATE_EXTENSIONS as readonly string[]).includes(path.extname(d.name).toLowerCase())) {
      const st = await fs.stat(abs)
      out.push({ path: path.relative(root, abs).split(path.sep).join('/'), size: st.size, modified: st.mtime.toISOString() })
    }
  }
}

export const listTemplates = async (root = getTemplateRoot()): Promise<TemplateEntry[]> => {
  const out: TemplateEntry[] = []
  await walk(root, root, out)
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

export const readTemplate = async (rel: string, root = getTemplateRoot()) => {
  const abs = resolveTemplatePath(rel, root)
  if (!abs) return null
  try { return await fs.readFile(abs, 'utf-8') } catch { return null }
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-')

/** Back up the current file (if any) then write atomically. Only overwrites existing files. */
export const writeTemplate = async (
  rel: string, content: string, root = getTemplateRoot(), historyRoot = getHistoryRoot(),
): Promise<{ backup: string | null } | null> => {
  const abs = resolveTemplatePath(rel, root)
  if (!abs) return null
  const current = await fs.readFile(abs, 'utf-8') // throws ENOENT: phase 1 does not create files
  let backup: string | null = null
  if (current !== content) {
    const dir = path.join(historyRoot, rel.replace(/\\/g, '/'))
    await fs.mkdir(dir, { recursive: true })
    backup = `${stamp()}${path.extname(rel)}`
    await fs.writeFile(path.join(dir, backup), current, 'utf-8')
  }
  const tmp = `${abs}.${process.pid}.tmp`
  await fs.writeFile(tmp, content, 'utf-8')
  await fs.rename(tmp, abs)
  return { backup }
}

export const listHistory = async (rel: string, root = getTemplateRoot(), historyRoot = getHistoryRoot()): Promise<string[]> => {
  if (!resolveTemplatePath(rel, root)) return []
  try {
    return (await fs.readdir(path.join(historyRoot, rel.replace(/\\/g, '/')))).sort().reverse()
  } catch { return [] }
}

export const readHistory = async (rel: string, version: string, root = getTemplateRoot(), historyRoot = getHistoryRoot()) => {
  if (!resolveTemplatePath(rel, root) || !/^[\w-]+\.(json|textile)$/.test(version)) return null
  try { return await fs.readFile(path.join(historyRoot, rel.replace(/\\/g, '/'), version), 'utf-8') } catch { return null }
}
