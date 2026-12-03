import { renderTemplatePreview } from '../../../utils/templatePreview'

const MAX_CONTENT = 300 * 1024

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  if (typeof body?.path !== 'string' || typeof body?.content !== 'string' || body.content.length > MAX_CONTENT) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid request' })
  }
  return renderTemplatePreview(body.path, body.content)
})
