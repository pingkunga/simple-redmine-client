/**
 * Approximate Textile -> HTML renderer for the admin template editor preview.
 *
 * Covers only the syntax our Redmine templates use (headings, tables with cell attributes such as
 * `|={background:cyan}.`, lists, links, <pre>, {{toc}}, [BNZ...] placeholders). It is NOT a full Textile
 * implementation: Redmine's RedCloth may render slightly differently.
 *
 * Safety: all input is HTML-escaped before any markup is produced, only http(s) links are linked and
 * inline CSS is limited to a small whitelist, so the result is safe to use with v-html.
 */

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const ALLOWED_CSS_PROPS = new Set(['background', 'background-color', 'color', 'text-align', 'font-weight'])
const SAFE_CSS_VALUE = /^[#\w(),.% -]+$/

const parseStyle = (css: string): string => {
  const out: string[] = []
  for (const decl of css.split(';')) {
    const i = decl.indexOf(':')
    if (i === -1) continue
    const prop = decl.slice(0, i).trim().toLowerCase()
    const value = decl.slice(i + 1).trim()
    if (!ALLOWED_CSS_PROPS.has(prop) || !SAFE_CSS_VALUE.test(value) || /url|expression/i.test(value)) continue
    out.push(`${prop}:${value}`)
  }
  return out.join(';')
}

/** Inline formatting. Placeholders/links are stashed first so their underscores/asterisks are not re-formatted. */
const renderInline = (raw: string): string => {
  const stash: string[] = []
  const hold = (html: string) => `\u0000${stash.push(html) - 1}\u0000`

  const fmt = (escaped: string): string => {
    let s = escaped.replace(/\[BNZ[A-Z0-9_]*\]/g, m => hold(`<mark class="tpl-ph">${m}</mark>`))
    s = s.replace(/\{\{toc\}\}/gi, () => hold('<span class="tpl-toc">[ TOC ]</span>'))
    s = s.replace(/@([^@\s](?:[^@]*[^@\s])?)@/g, '<code>$1</code>')
    s = s.replace(/(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])/g, '<strong>$1</strong>')
    s = s.replace(/(?<![\w])_(?!\s)(.+?)(?<!\s)_(?![\w])/g, '<em>$1</em>')
    return s
  }

  let s = escapeHtml(raw)
  // "text":http://url  (quotes are already &quot;)
  s = s.replace(/&quot;(.+?)&quot;:(https?:\/\/[^\s<|]+)/g, (_m, text: string, url: string) =>
    hold(`<a href="${url}" target="_blank" rel="noopener noreferrer">${fmt(text)}</a>`))
  // bare URLs
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<|)]+)/g, (_m, pre: string, url: string) =>
    `${pre}${hold(`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`)}`)
  s = fmt(s)

  // restore stash (entries may contain other tokens)
  for (let i = 0; i < 5 && s.includes('\u0000'); i++) {
    s = s.replace(/\u0000(\d+)\u0000/g, (_m, n: string) => stash[Number(n)] ?? '')
  }
  return s
}

const CELL_ATTR_PREFIX = /^((?:[\\/]\d+|_|[=<>^~]|\{[^}]*\})+)\.(?: |(?=\S)|$)/
const CELL_ATTR_TOKEN = /[\\/]\d+|_|[=<>^~]|\{[^}]*\}/g

export interface ParsedCell {
  tag: 'td' | 'th'
  text: string
  colspan: number
  rowspan: number
  attrs: string[]
  styles: string[]
  /** `{css}` blocks that the preview ignores (non-whitelisted property/value). */
  ignoredCss: string[]
}

/** Split a raw table cell into its Textile attributes and text. Shared by the renderer and the linter. */
export const parseCell = (cell: string): ParsedCell => {
  let text = cell.trim()
  const out: ParsedCell = { tag: 'td', text, colspan: 1, rowspan: 1, attrs: [], styles: [], ignoredCss: [] }

  const m = CELL_ATTR_PREFIX.exec(text)
  if (m) {
    text = text.slice(m[0].length).trim()
    for (const tok of m[1]!.match(CELL_ATTR_TOKEN) ?? []) {
      if (tok === '_') out.tag = 'th'
      else if (tok === '=') out.styles.push('text-align:center')
      else if (tok === '<') out.styles.push('text-align:left')
      else if (tok === '>') out.styles.push('text-align:right')
      else if (tok === '^') out.styles.push('vertical-align:top')
      else if (tok === '~') out.styles.push('vertical-align:bottom')
      else if (tok.startsWith('/')) { out.rowspan = Number(tok.slice(1)); out.attrs.push(`rowspan="${out.rowspan}"`) }
      else if (tok.startsWith('\\')) { out.colspan = Number(tok.slice(1)); out.attrs.push(`colspan="${out.colspan}"`) }
      else if (tok.startsWith('{')) {
        const css = parseStyle(tok.slice(1, -1))
        if (css) out.styles.push(css)
        else out.ignoredCss.push(tok)
      }
    }
  }
  out.text = text
  return out
}

const renderCell = (cell: string): string => {
  const c = parseCell(cell)
  const attrs = [...c.attrs]
  if (c.styles.length) attrs.push(`style="${c.styles.join(';')}"`)
  return `<${c.tag}${attrs.length ? ' ' + attrs.join(' ') : ''}>${renderInline(c.text)}</${c.tag}>`
}

const renderTable = (lines: string[]): string => {
  const rows = lines.map((line) => {
    let t = line.trim()
    t = t.replace(/^\|/, '').replace(/\|$/, '')
    return `<tr>${t.split('|').map(renderCell).join('')}</tr>`
  })
  return `<table>${rows.join('')}</table>`
}

const LIST_ITEM = /^([*#]+|-) +(.*)$/

const renderList = (items: { marker: string; text: string }[]): string => {
  let html = ''
  const stack: string[] = [] // open tags
  for (const { marker, text } of items) {
    const depth = marker === '-' ? 1 : marker.length
    const tag = marker.endsWith('#') ? 'ol' : 'ul'
    while (stack.length > depth) html += `</li></${stack.pop()}>`
    if (stack.length === depth) html += '</li>'
    while (stack.length < depth) { html += `<${tag}>`; stack.push(tag) }
    html += `<li>${renderInline(text)}`
  }
  while (stack.length) html += `</li></${stack.pop()}>`
  return html
}

export const renderTextilePreview = (src: string): string => {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let para: string[] = []
  let i = 0

  const flush = () => {
    if (para.length) out.push(`<p>${para.map(renderInline).join('<br>')}</p>`)
    para = []
  }

  while (i < lines.length) {
    const line = lines[i]!

    if (/^\s*<pre>/i.test(line)) {
      flush()
      const buf: string[] = [line.replace(/^\s*<pre>/i, '')]
      while (!/<\/pre>/i.test(buf[buf.length - 1]!) && ++i < lines.length) buf.push(lines[i]!)
      out.push(`<pre>${escapeHtml(buf.join('\n').replace(/<\/pre>.*$/is, '').replace(/^\n|\n$/g, ''))}</pre>`)
      i++
      continue
    }

    if (line.trim() === '') { flush(); i++; continue }

    const h = /^h([1-6])\.\s+(.*)$/.exec(line)
    if (h) { flush(); out.push(`<h${h[1]}>${renderInline(h[2]!)}</h${h[1]}>`); i++; continue }

    if (/^\s*\|.*\|\s*$/.test(line)) {
      flush()
      const rows: string[] = []
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]!)) rows.push(lines[i++]!)
      out.push(renderTable(rows))
      continue
    }

    if (LIST_ITEM.test(line)) {
      flush()
      const items: { marker: string; text: string }[] = []
      while (i < lines.length && LIST_ITEM.test(lines[i]!)) {
        const m = LIST_ITEM.exec(lines[i]!)!
        items.push({ marker: m[1]!, text: m[2]! })
        i++
      }
      out.push(renderList(items))
      continue
    }

    para.push(line)
    i++
  }
  flush()
  return out.join('\n')
}
