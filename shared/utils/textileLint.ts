import { parseCell } from './textilePreview'

export interface TextileIssue { line: number; message: string }

const PLACEHOLDER = /\[BNZ[A-Z0-9_]*\]/g
const ROW = /^\s*\|.*\|\s*$/

/**
 * Lint a Textile template: report text that *looks like* Textile but would not be rendered as markup
 * (the same constructs the preview falls through to plain text). Warnings only; it only knows the subset
 * our templates use, so "no issues" does not guarantee Redmine renders it identically.
 */
export const lintTextile = (src: string): TextileIssue[] => {
  const issues: TextileIssue[] = []
  const warn = (line: number, message: string) => issues.push({ line, message })
  const lines = src.replace(/\r\n?/g, '\n').split('\n')

  let preOpenAt = 0
  let carry: number[] = []
  let firstRowCols = 0
  let inTable = false

  lines.forEach((line, idx) => {
    const n = idx + 1

    // <pre> ... </pre>
    if (preOpenAt) {
      if (/<\/pre>/i.test(line)) preOpenAt = 0
      return
    }
    if (/^\s*<pre>/i.test(line)) {
      if (!/<\/pre>/i.test(line)) preOpenAt = n
      inTable = false
      return
    }
    if (/<\/pre>/i.test(line)) warn(n, '</pre> without a matching <pre>')

    const trimmed = line.trim()

    // Table rows
    if (ROW.test(line)) {
      if (!inTable) { inTable = true; carry = []; firstRowCols = 0 }
      const cells = trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|')
      let col = 0
      const skipSpanned = () => { while ((carry[col] ?? 0) > 0) { carry[col]!--; col++ } }
      const pending: [number, number][] = []
      for (const raw of cells) {
        const c = parseCell(raw)
        for (const css of c.ignoredCss) warn(n, `Cell style ${css} is not recognised (ignored in preview)`)
        if (/^\s*(?:[_=<>^~]*\{[^}]*\}[_=<>^~]*)(?!\.|[_=<>^~{])/.test(raw) && c.text === raw.trim()) {
          warn(n, `Cell attributes need a "." before the text: ${raw.trim().slice(0, 30)}`)
        }
        skipSpanned()
        if (c.rowspan > 1) pending.push([col, c.rowspan - 1])
        col += c.colspan
      }
      skipSpanned()
      for (const [startCol, rows] of pending) carry[startCol] = rows
      if (firstRowCols === 0) firstRowCols = col
      else if (col !== firstRowCols) warn(n, `Table row has ${col} columns but the first row has ${firstRowCols}`)
      return
    }
    inTable = false

    if (trimmed.startsWith('|')) warn(n, 'Table row is not closed with "|"')

    if (trimmed === '') return

    // Headings / lists written without the required space
    if (/^h[1-6]\.\S/.test(trimmed)) warn(n, 'Heading needs a space after "hN."')
    if (/^\*+[^\s*]/.test(trimmed) && !/^\*+[^\s*].*\*/.test(trimmed)) warn(n, 'List item needs a space after "*"')

    // Macros
    if (/\{\{toc\}\}/i.test(trimmed) && !/^\{\{toc\}\}$/i.test(trimmed)) warn(n, '{{toc}} should be alone on its line')

    // Inline: strip placeholders and URLs first so their characters are not counted
    const text = trimmed.replace(PLACEHOLDER, '').replace(/https?:\/\/[^\s)*]+/g, '')
    const stars = (text.replace(/^[*#]+\s+/, '').match(/\*/g) ?? []).length
    const looksLikeList = /^\*+[^\s*]/.test(trimmed) && !/^\*+[^\s*].*\*/.test(trimmed)
    if (stars % 2 === 1 && !looksLikeList) warn(n, 'Unbalanced "*" (bold not closed?)')
    if (/"[^"]+":(?!https?:\/\/)\S/.test(trimmed)) warn(n, 'Link target must start with http:// or https://')
  })

  if (preOpenAt) warn(preOpenAt, '<pre> is never closed')
  return issues
}
