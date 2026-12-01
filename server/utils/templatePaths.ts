import path from 'node:path'

export const TEMPLATE_EXTENSIONS = ['.json', '.textile'] as const

/** Root folder holding all editable issue templates. */
export const getTemplateRoot = () => path.join(process.cwd(), 'public', 'IssueTemplate')

const SAFE_SEGMENT = /^[\w][\w.-]*$/

/** A buildinvset layout name must be a single, plain folder name (no separators, no "..", no leading dot). */
export const isSafeLayoutName = (layout: unknown): layout is string =>
  typeof layout === 'string' && SAFE_SEGMENT.test(layout) && !layout.includes('..')

/**
 * Resolve a template-relative path (e.g. "DevTracker/FeatureTemplate.textile") to an absolute path
 * that is guaranteed to stay inside the template root. Returns null for anything else
 * (traversal, absolute paths, NUL bytes, disallowed extensions).
 */
export const resolveTemplatePath = (relPath: unknown, root: string = getTemplateRoot()): string | null => {
  if (typeof relPath !== 'string' || relPath === '' || relPath.includes('\0')) return null
  const normalized = relPath.replace(/\\/g, '/')
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null
  if (normalized.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')) return null

  const ext = path.extname(normalized).toLowerCase()
  if (!(TEMPLATE_EXTENSIONS as readonly string[]).includes(ext)) return null

  const absRoot = path.resolve(root)
  const abs = path.resolve(absRoot, normalized)
  if (!abs.startsWith(absRoot + path.sep)) return null
  return abs
}
