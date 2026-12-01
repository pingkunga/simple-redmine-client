import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { renderTextilePreview as render } from './textilePreview'

const collect = (dir: string, out: string[] = []) => {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name)
    if (d.isDirectory()) collect(p, out)
    else if (d.name.endsWith('.textile')) out.push(p)
  }
  return out
}

describe('renderTextilePreview', () => {
  it('renders centred cell with background colour', () => {
    const html = render('|={background:cyan}. [BNZX]|')
    expect(html).toContain('<td style="text-align:center;background:cyan">')
    expect(html).toContain('<mark class="tpl-ph">[BNZX]</mark>')
  })

  it('renders header, centred and hex-background cells', () => {
    const html = render('|_. A|=. b|={background:#00FFFF}. c|')
    expect(html).toContain('<th>A</th>')
    expect(html).toContain('<td style="text-align:center">b</td>')
    expect(html).toContain('background:#00FFFF')
  })

  it('supports rowspan with and without a space', () => {
    expect(render('|/2. a|/2.b|')).toBe('<table><tr><td rowspan="2">a</td><td rowspan="2">b</td></tr></table>')
  })

  it('does not treat "1.2" as cell attributes', () => {
    expect(render('|1.2|')).toContain('<td>1.2</td>')
  })

  it('renders headings, lists, bold and links', () => {
    const html = render('h2. Title\n\n* one\n* two\n\n*Bold:*\n"v":https://a.b/c')
    expect(html).toContain('<h2>Title</h2>')
    expect(html).toContain('<ul><li>one</li><li>two</li></ul>')
    expect(html).toContain('<strong>Bold:</strong>')
    expect(html).toContain('<a href="https://a.b/c"')
  })

  it('does not italicise underscores inside placeholders', () => {
    const html = render('[BNZA_B_C] and [BNZD_E]')
    expect(html).not.toContain('<em>')
  })

  it('keeps <pre> as escaped code', () => {
    expect(render('<pre>\n<b>x</b>\n</pre>')).toBe('<pre>&lt;b&gt;x&lt;/b&gt;</pre>')
  })

  it('neutralises hostile input', () => {
    const html = render('<script>alert(1)</script>\n|{background:url(javascript:x)}. a|\n"x":javascript:alert(1)')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('url(')
    expect(html).not.toContain('href="javascript')
  })

  it('renders every real .textile template without leftover markers', () => {
    const root = path.join(process.cwd(), 'public', 'IssueTemplate')
    const files = collect(root)
    expect(files.length).toBeGreaterThan(0)
    for (const f of files) {
      const html = render(fs.readFileSync(f, 'utf-8'))
      expect(html.length, f).toBeGreaterThan(0)
      expect(html, f).not.toMatch(/\|_\.|\|=\.|\|=\{/)
      expect(html, f).not.toMatch(/(^|\n)h[1-6]\. /)
    }
  })
})
