import { writeTemplate } from '../../../utils/templateFiles'
import { validateTemplate } from '../../../utils/templateValidate'
import { resolveTemplatePath } from '../../../utils/templatePaths'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const rel = body?.path
  const content = body?.content
  if (!resolveTemplatePath(rel) || typeof content !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid path or content' })
  }

  const validation = validateTemplate(rel, content)
  if (!validation.ok) {
    throw createError({ statusCode: 422, statusMessage: 'Validation failed', data: validation })
  }

  try {
    const result = await writeTemplate(rel, content)
    return { success: true, backup: result?.backup ?? null, validation }
  } catch (e: any) {
    if (e?.code === 'ENOENT') throw createError({ statusCode: 404, statusMessage: 'Template not found (creating files is not supported)' })
    throw createError({ statusCode: 500, statusMessage: `Failed to save: ${e.message}` })
  }
})
