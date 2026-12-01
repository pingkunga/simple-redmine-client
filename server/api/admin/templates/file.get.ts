import { readTemplate, listHistory, readHistory } from '../../../utils/templateFiles'
import { validateTemplate } from '../../../utils/templateValidate'

export default defineEventHandler(async (event) => {
  const { path: rel, version } = getQuery(event) as { path?: string; version?: string }
  if (typeof rel !== 'string') throw createError({ statusCode: 400, statusMessage: 'Invalid path' })

  const content = version ? await readHistory(rel, version) : await readTemplate(rel)
  if (content === null) throw createError({ statusCode: 404, statusMessage: 'Template not found' })

  return { path: rel, content, validation: validateTemplate(rel, content), history: await listHistory(rel) }
})
