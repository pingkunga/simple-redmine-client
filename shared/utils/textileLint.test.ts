import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { lintTextile } from './textileLint'

const msgs = (s: string) => lintTextile(s).map(i => `${i.line}:${i.message}`)

describe('lintTextile', () => {
  it('flags an unclosed table row', () => {
    expect(msgs('|a|b')).toEqual(['1:Table row is not closed with "|"'])
  })

  it('flags cell attributes missing the dot', () => {
    expect(msgs('|={background:cyan} x|')[0]).toContain('need a "."')
  })

  it('flags unsupported cell CSS', () => {
    expect(msgs('|{position:fixed}. x|')[0]).toContain('not recognised')
  })

  it('flags a row with a different column count', () => {
    expect(msgs('|a|b|\n|c|')).toEqual(['2:Table row has 1 columns but the first row has 2'])
  })

  it('accepts rowspan across rows and colspan', () => {
    expect(msgs('|/2. a|b|c|\n|d|e|\n|\\2. x|y|')).toEqual([])
  })

  it('flags heading and list without a space', () => {
    expect(msgs('h2.Title')).toEqual(['1:Heading needs a space after "hN."'])
    expect(msgs('*item')).toEqual(['1:List item needs a space after "*"'])
  })

  it('does not flag bold lines, #text or placeholders with underscores', () => {
    expect(msgs('*Bold:*\n#CODETEST Automate\n[BNZA_B] x')).toEqual([])
  })

  it('flags unbalanced bold, bad link target, unclosed pre, stray </pre>', () => {
    expect(msgs('a *b')[0]).toContain('Unbalanced')
    expect(msgs('"x":ftp://a')[0]).toContain('Link target')
    expect(msgs('<pre>\nx')).toEqual(['1:<pre> is never closed'])
    expect(msgs('x\n</pre>')[0]).toContain('without a matching')
  })

  it('flags {{toc}} in the middle of a line', () => {
    expect(msgs('see {{toc}} here')[0]).toContain('{{toc}}')
    expect(msgs('{{toc}}')).toEqual([])
  })

  it('ignores content inside <pre>', () => {
    expect(msgs('<pre>\n|a|b\nh2.x\n</pre>')).toEqual([])
  })

  it('reports only the known finding for the shipped .textile templates', () => {
    const collect = (dir: string, out: string[] = []) => {
      for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, d.name)
        if (d.isDirectory()) collect(p, out)
        else if (d.name.endsWith('.textile')) out.push(p)
      }
      return out
    }
    const root = path.join(process.cwd(), 'public', 'IssueTemplate')
    const found: string[] = []
    for (const f of collect(root)) {
      for (const i of lintTextile(fs.readFileSync(f, 'utf-8'))) {
        found.push(`${path.relative(root, f).replace(/\\/g, '/')}:${i.line}:${i.message}`)
      }
    }
    // Real finding, not noise: the link is written "text":"http://..." (target quoted), which Textile does not link.
    // Accepted: the Merge template writes one table row's cell across several lines (row closes on line 38).
    expect(found).toEqual([
      'BuildNETCommonTemplate.textile:17:Link target must start with http:// or https://',
      'DevTracker/ProgramSpecTemplate_Merge.textile:35:Table row is not closed with "|"',
    ])
  })
})
