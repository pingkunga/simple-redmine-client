import { lintTextile } from '../../shared/utils/textileLint'

export const MAX_TEMPLATE_BYTES = 256 * 1024

export interface TemplateValidation {
  ok: boolean
  errors: string[]
  warnings: string[]
  /** Distinct [BNZ...] placeholders found in the text. */
  placeholders: string[]
}

const TOKEN = /\[BNZ[A-Z0-9_]*\]/g
// Looks like a placeholder but is not exactly one (typo / lowercase / spaces)
const NEAR_MISS = /\[\s*bnz[^\]\n]*\]/gi

/**
 * Validate a template before it is saved.
 * - .json: every [BNZ...] token is swapped for `1` (valid both bare and inside quotes), then JSON.parse.
 *   This mirrors the mappers, which substitute numbers bare, `null`, or JSON-escaped strings.
 * - .textile: size/NUL checks, plus lint warnings (never errors) for Textile that would not render as markup.
 */
export const validateTemplate = (relPath: string, content: string): TemplateValidation => {
  const errors: string[] = []
  const warnings: string[] = []
  const placeholders = [...new Set(content.match(TOKEN) ?? [])]

  if (Buffer.byteLength(content, 'utf-8') > MAX_TEMPLATE_BYTES) errors.push(`File is larger than ${MAX_TEMPLATE_BYTES / 1024} KB`)
  if (content.includes('\0')) errors.push('File contains NUL characters')

  for (const m of content.match(NEAR_MISS) ?? []) {
    if (!/^\[BNZ[A-Z0-9_]*\]$/.test(m)) warnings.push(`Suspicious placeholder: ${m}`)
  }

  if (relPath.toLowerCase().endsWith('.textile') && errors.length === 0) {
    for (const i of lintTextile(content)) warnings.push(`Line ${i.line}: ${i.message}`)
  }

  if (relPath.toLowerCase().endsWith('.json') && errors.length === 0) {
    try {
      JSON.parse(content.replace(TOKEN, '1'))
    } catch (e: any) {
      errors.push(`Invalid JSON: ${e.message}`)
    }
  }

  return { ok: errors.length === 0, errors, warnings, placeholders }
}
