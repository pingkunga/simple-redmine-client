import { listTemplates } from '../../../utils/templateFiles'

export default defineEventHandler(async () => ({ files: await listTemplates() }))
