import { readTemplate } from './templateFiles'
import { resolveTemplatePath } from './templatePaths'
import { buildReplacementsForTemplate, replaceAll } from './buildInvSetTemplateMapper'

export interface TemplatePreviewResult { applied: boolean; content: string; warning?: string }

/**
 * Fill [BNZ...] placeholders of a .textile using the build_parameters.json that sits in the same folder,
 * with the same replacement rules as the real Build Inventory Set request. Never throws for data problems:
 * on any failure the content is returned unchanged (applied: false).
 */
export const renderTemplatePreview = async (rel: unknown, content: string, root?: string): Promise<TemplatePreviewResult> => {
  if (typeof rel !== 'string' || !rel.toLowerCase().endsWith('.textile') || !resolveTemplatePath(rel, root)) {
    return { applied: false, content }
  }
  const normalized = rel.replace(/\\/g, '/')
  const i = normalized.lastIndexOf('/')
  const dir = i === -1 ? '' : normalized.slice(0, i + 1)
  const params = await readTemplate(`${dir}build_parameters.json`, root)
  if (params === null) return { applied: false, content }

  try {
    const replacements = buildReplacementsForTemplate(normalized.slice(i + 1), JSON.parse(params))
    if (!replacements) return { applied: false, content }
    return { applied: true, content: replaceAll(content, replacements) }
  } catch (e: any) {
    return { applied: false, content, warning: `build_parameters.json could not be applied: ${e?.message ?? e}` }
  }
}
