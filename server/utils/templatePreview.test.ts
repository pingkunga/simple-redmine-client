import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { renderTemplatePreview } from './templatePreview'
import { buildReplacementsForTemplate } from './buildInvSetTemplateMapper'

let root: string
beforeEach(async () => {
  root = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'tplprev-')), 'IssueTemplate')
  await fs.mkdir(path.join(root, 'buildinvset', 'Default'), { recursive: true })
  await fs.mkdir(path.join(root, 'DevTracker'), { recursive: true })
  await fs.writeFile(path.join(root, 'DevTracker', 'F.textile'), 'h2. [BNZTARGETVERSION]')
})
afterEach(async () => { await fs.rm(path.dirname(root), { recursive: true, force: true }) })

const writeParams = (json: string) => fs.writeFile(path.join(root, 'buildinvset', 'Default', 'build_parameters.json'), json)
const SPRING = 'buildinvset/Default/BuildInvsSpringTemplate_Default.textile'

describe('buildReplacementsForTemplate', () => {
  it('maps by file name prefix and returns null for others', () => {
    const req: any = { buildDOTNET: { buildInvSetDOTNETCoreWindows: {}, buildInvSetDOTNETCustomContainerTSY: {}, buildInvSetDOTNETCoreContainer: {} }, buildSpringBoot: { buildInvSetGatewayCore: {}, buildInvSetGatewayCustomTSY: {} }, buildVB6: {} }
    expect(buildReplacementsForTemplate('BuildInvsNETTemplate_Default.textile', req)).toHaveProperty('[BNZBUILDNETWIN]')
    expect(buildReplacementsForTemplate('BuildInvsVB6Template_Default.textile', req)).toHaveProperty('[BNZBUILDVB6]')
    expect(buildReplacementsForTemplate('BuildInvsSpringTemplate_Default.textile', req)).toHaveProperty('[BNZBUILDSPRING_CORE]')
    expect(buildReplacementsForTemplate('FeatureTemplate.textile', req)).toBeNull()
  })
})

describe('renderTemplatePreview', () => {
  it('fills placeholders from sibling build_parameters.json using the editor content', async () => {
    await writeParams(JSON.stringify({
      targetVersion: { name: '9.9.9' },
      buildSpringBoot: { buildInvSetGatewayCore: { deployNexusDr: true }, buildInvSetGatewayCustomTSY: {} },
    }))
    const r = await renderTemplatePreview(SPRING, '[BNZTARGETVERSION] | [BNZBUILDSPRING_CORE_DEPLOYNEXUSDR] | [BNZBUILDSPRING_TSY_DEPLOYNEXUSDR]', root)
    expect(r).toEqual({ applied: true, content: '9.9.9 | / | ' })
  })
  it('returns content unchanged when there is no sibling build_parameters.json', async () => {
    expect(await renderTemplatePreview('DevTracker/F.textile', 'x [BNZTARGETVERSION]', root)).toEqual({ applied: false, content: 'x [BNZTARGETVERSION]' })
  })
  it('returns content unchanged for non-buildinvset file names', async () => {
    await writeParams('{}')
    await fs.writeFile(path.join(root, 'buildinvset', 'Default', 'Other.textile'), 'x')
    expect((await renderTemplatePreview('buildinvset/Default/Other.textile', 'x', root)).applied).toBe(false)
  })
  it('warns instead of throwing on bad JSON or missing fields', async () => {
    await writeParams('{ nope')
    expect(await renderTemplatePreview(SPRING, 'x', root)).toMatchObject({ applied: false, content: 'x', warning: expect.any(String) })
    await writeParams('{}')
    expect((await renderTemplatePreview(SPRING, 'x', root)).warning).toBeTruthy()
  })
  it('rejects traversal and non-textile paths', async () => {
    expect((await renderTemplatePreview('../x.textile', 'x', root)).applied).toBe(false)
    expect((await renderTemplatePreview('buildinvset/Default/build_parameters.json', 'x', root)).applied).toBe(false)
    expect((await renderTemplatePreview(42, 'x', root)).applied).toBe(false)
  })
})
