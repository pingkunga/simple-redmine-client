<template>
  <div class="flex flex-col gap-4 max-w-7xl mx-auto w-full">
    <div class="flex justify-between items-center border-b border-gray-200 dark:border-gray-700 pb-4">
      <div>
        <h1 class="text-2xl font-bold">Template Editor</h1>
        <p class="text-sm text-gray-500">Edit templates in <code>public/IssueTemplate</code> (.json / .textile). Changes take effect immediately and a backup is kept on every save.</p>
      </div>
      <div class="flex items-center gap-2">
        <UButton color="neutral" variant="soft" icon="i-mdi-check-circle-outline" :disabled="!selected" @click="runValidate">Validate</UButton>
        <UButton v-if="isJson" color="neutral" variant="soft" icon="i-mdi-code-braces" :disabled="!selected" @click="formatJson">Format</UButton>
        <UButton color="neutral" variant="soft" icon="i-mdi-undo" :disabled="!dirty" @click="revert">Revert</UButton>
        <UButton color="primary" icon="i-mdi-content-save" :loading="saving" :disabled="!dirty" @click="save">Save</UButton>
      </div>
    </div>

    <div class="grid grid-cols-12 gap-4">
      <!-- File tree -->
      <aside class="col-span-12 md:col-span-3 border border-gray-200 dark:border-gray-800 rounded-lg p-2 max-h-[75vh] overflow-auto">
        <div v-for="(files, folder) in grouped" :key="folder" class="mb-3">
          <div class="px-2 py-1 text-xs font-semibold text-gray-400 uppercase tracking-wider">{{ folder }}</div>
          <button
            v-for="f in files" :key="f.path" type="button"
            class="w-full text-left px-2 py-1 rounded text-sm hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-2"
            :class="f.path === selected ? 'bg-gray-100 dark:bg-gray-800 font-medium' : ''"
            @click="openFile(f.path)"
          >
            <UIcon :name="f.path.endsWith('.json') ? 'i-mdi-code-json' : 'i-mdi-file-document-outline'" />
            <span class="truncate">{{ f.name }}</span>
          </button>
        </div>
        <p v-if="!files.length && !loading" class="text-sm text-gray-500 p-2">No template files found</p>
      </aside>

      <!-- Editor -->
      <section class="col-span-12 md:col-span-9 flex flex-col gap-3">
        <div v-if="selected" class="flex items-center justify-between gap-2">
          <div class="font-mono text-sm">{{ selected }}<span v-if="viewingVersion" class="ml-2 text-amber-600">(viewing old version {{ viewingVersion }})</span></div>
          <div v-if="history.length" class="flex items-center gap-2 text-sm">
            <span class="text-gray-500">History</span>
            <select v-model="historyPick" class="border border-gray-300 dark:border-gray-700 rounded px-2 py-1 bg-transparent" @change="loadHistory">
              <option value="">— Current —</option>
              <option v-for="h in history" :key="h" :value="h">{{ h }}</option>
            </select>
          </div>
        </div>

        <div v-if="isTextile" class="flex items-center gap-2 text-sm">
          <button
            v-for="m in viewModes" :key="m.value" type="button"
            class="px-2 py-1 rounded border border-gray-200 dark:border-gray-700"
            :class="viewMode === m.value ? 'bg-primary-50 dark:bg-primary-950 font-medium' : 'hover:bg-gray-100 dark:hover:bg-gray-800'"
            @click="viewMode = m.value"
          >{{ m.label }}</button>
          <label class="flex items-center gap-1 ml-2 cursor-pointer">
            <input v-model="fillValues" type="checkbox"> Fill values from build_parameters.json
          </label>
          <span class="text-xs text-gray-500">Approximate preview — Redmine may render slightly differently</span>
          <span v-if="fillValues && previewNote" class="text-xs text-amber-600">⚠ {{ previewNote }}</span>
        </div>

        <div class="grid gap-3" :class="showEditor && showPreview ? 'lg:grid-cols-2' : 'grid-cols-1'">
          <textarea
            v-show="showEditor"
            v-model="content" :disabled="!selected" spellcheck="false" wrap="off"
            class="w-full h-[60vh] font-mono text-sm p-3 border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="Select a file from the list on the left"
          />
          <div
            v-if="showPreview"
            class="textile-preview h-[60vh] overflow-auto p-3 border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-gray-900 text-sm"
            v-html="previewHtml"
          />
        </div>

        <div v-if="validation" class="text-sm space-y-1">
          <p v-for="e in validation.errors" :key="e" class="text-red-600">✗ {{ e }}</p>
          <p v-for="w in validation.warnings" :key="w" class="text-amber-600">⚠ {{ w }}</p>
          <p v-if="validation.ok && !validation.errors.length" class="text-green-600">✓ Validation passed</p>
          <div v-if="validation.placeholders.length" class="flex flex-wrap gap-1 pt-1">
            <span class="text-gray-500 mr-1">Placeholders:</span>
            <code v-for="p in validation.placeholders" :key="p" class="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800">{{ p }}</code>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Entry { path: string; size: number; modified: string }
interface Validation { ok: boolean; errors: string[]; warnings: string[]; placeholders: string[] }

const toast = useToast()
const files = ref<Entry[]>([])
const loading = ref(true)
const selected = ref('')
const content = ref('')
const original = ref('')
const validation = ref<Validation | null>(null)
const history = ref<string[]>([])
const historyPick = ref('')
const viewingVersion = ref('')
const saving = ref(false)

const dirty = computed(() => !!selected.value && (content.value !== original.value || !!viewingVersion.value))
const isJson = computed(() => selected.value.toLowerCase().endsWith('.json'))

const isTextile = computed(() => selected.value.toLowerCase().endsWith('.textile'))
const viewModes = [
  { value: 'edit', label: 'Edit' },
  { value: 'split', label: 'Split' },
  { value: 'preview', label: 'Preview' },
] as const
const viewMode = ref<'edit' | 'split' | 'preview'>('split')
const showEditor = computed(() => !isTextile.value || viewMode.value !== 'preview')
const showPreview = computed(() => isTextile.value && viewMode.value !== 'edit')

// Debounced so typing in a large template stays smooth.
const previewHtml = ref('')
const fillValues = ref(true)
const previewNote = ref('')
let previewTimer: ReturnType<typeof setTimeout> | undefined
let previewSeq = 0
const updatePreview = async () => {
  const seq = ++previewSeq
  if (!isTextile.value) { previewHtml.value = ''; previewNote.value = ''; return }
  let text = content.value
  let note = ''
  if (fillValues.value) {
    // Server fills [BNZ...] from the sibling build_parameters.json (same rules as the real request).
    try {
      const r = await $fetch<{ applied: boolean; content: string; warning?: string }>('/api/admin/templates/preview', {
        method: 'POST', body: { path: selected.value, content: content.value },
      })
      if (r.applied) text = r.content
      else note = r.warning || 'No build_parameters.json next to this file — showing raw placeholders'
    } catch (e) {
      note = `Fill values failed: ${errMsg(e)}`
    }
  }
  if (seq !== previewSeq) return // a newer update superseded this one
  previewNote.value = note
  previewHtml.value = renderTextilePreview(text)
}
watch([content, isTextile, fillValues], () => {
  clearTimeout(previewTimer)
  previewTimer = setTimeout(updatePreview, 250)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(previewTimer))

const grouped = computed(() => {
  const out: Record<string, { path: string; name: string }[]> = {}
  for (const f of files.value) {
    const i = f.path.lastIndexOf('/')
    const folder = i === -1 ? '(root)' : f.path.slice(0, i)
    ;(out[folder] ??= []).push({ path: f.path, name: f.path.slice(i + 1) })
  }
  return out
})

const errMsg = (e: any) => e?.data?.statusMessage || e?.statusMessage || e?.message || 'Unknown error'

const loadList = async () => {
  try {
    files.value = (await $fetch<{ files: Entry[] }>('/api/admin/templates')).files
  } catch (e) {
    toast.add({ title: 'Failed to load file list', description: errMsg(e), color: 'error' })
  } finally {
    loading.value = false
  }
}

const loadFile = async (path: string, version?: string) => {
  const r = await $fetch<{ content: string; validation: Validation; history: string[] }>('/api/admin/templates/file', {
    query: { path, ...(version ? { version } : {}) },
  })
  content.value = r.content
  validation.value = r.validation
  if (!version) { original.value = r.content; history.value = r.history }
}

const openFile = async (path: string) => {
  if (dirty.value && !window.confirm('You have unsaved changes. Discard them?')) return
  try {
    selected.value = path
    historyPick.value = ''
    viewingVersion.value = ''
    await loadFile(path)
  } catch (e) {
    toast.add({ title: 'Failed to open file', description: errMsg(e), color: 'error' })
  }
}

const loadHistory = async () => {
  try {
    if (!historyPick.value) { viewingVersion.value = ''; await loadFile(selected.value); return }
    viewingVersion.value = historyPick.value
    await loadFile(selected.value, historyPick.value)
  } catch (e) {
    toast.add({ title: 'Failed to load history', description: errMsg(e), color: 'error' })
  }
}

const revert = async () => {
  historyPick.value = ''
  viewingVersion.value = ''
  await loadFile(selected.value)
}

// Client-side mirror of the server rule: [BNZ...] -> 1, then JSON.parse
const runValidate = () => {
  const errors: string[] = []
  const warnings: string[] = []
  const tokens = [...new Set(content.value.match(/\[BNZ[A-Z0-9_]*\]/g) ?? [])]
  for (const m of content.value.match(/\[\s*bnz[^\]\n]*\]/gi) ?? []) {
    if (!/^\[BNZ[A-Z0-9_]*\]$/.test(m)) warnings.push(`Suspicious placeholder: ${m}`)
  }
  if (isTextile.value) {
    for (const i of lintTextile(content.value)) warnings.push(`Line ${i.line}: ${i.message}`)
  }
  if (isJson.value) {
    try { JSON.parse(content.value.replace(/\[BNZ[A-Z0-9_]*\]/g, '1')) } catch (e: any) { errors.push(`Invalid JSON: ${e.message}`) }
  }
  validation.value = { ok: !errors.length, errors, warnings, placeholders: tokens }
}

const formatJson = () => {
  // Protect placeholders so formatting round-trips: bare tokens become a marker string and back.
  const marker = (t: string) => `"@@${t.slice(1, -1)}@@"`
  try {
    const safe = content.value.replace(/(?<!")\[(BNZ[A-Z0-9_]*)\](?!")/g, (m) => marker(m))
    const parsed = JSON.parse(safe)
    const out = JSON.stringify(parsed, null, 4).replace(/"@@(BNZ[A-Z0-9_]*)@@"/g, '[$1]')
    content.value = out
    runValidate()
  } catch (e: any) {
    toast.add({ title: 'Format failed', description: `Invalid JSON: ${e.message}`, color: 'error' })
  }
}

const save = async () => {
  runValidate()
  if (validation.value && !validation.value.ok) {
    toast.add({ title: 'Cannot save', description: validation.value.errors[0], color: 'error' })
    return
  }
  saving.value = true
  try {
    const r = await $fetch<{ backup: string | null }>('/api/admin/templates/file', {
      method: 'PUT', body: { path: selected.value, content: content.value },
    })
    toast.add({ title: 'Saved', description: r.backup ? `backup: ${r.backup}` : 'No changes', color: 'success' })
    historyPick.value = ''
    viewingVersion.value = ''
    await loadFile(selected.value)
    await loadList()
  } catch (e: any) {
    const v = e?.data?.data as Validation | undefined
    if (v) validation.value = v
    toast.add({ title: 'Save failed', description: errMsg(e), color: 'error' })
  } finally {
    saving.value = false
  }
}

onMounted(loadList)
</script>

<style scoped>
.textile-preview :deep(table) { border-collapse: collapse; margin: 0.5rem 0; }
.textile-preview :deep(th),
.textile-preview :deep(td) { border: 1px solid #9ca3af; padding: 2px 6px; vertical-align: top; }
.textile-preview :deep(th) { background: rgb(0 0 0 / 0.06); }
.textile-preview :deep(h1) { font-size: 1.5rem; font-weight: 700; margin: 0.75rem 0 0.25rem; }
.textile-preview :deep(h2) { font-size: 1.25rem; font-weight: 700; margin: 0.75rem 0 0.25rem; border-bottom: 1px solid #d1d5db; }
.textile-preview :deep(h3) { font-size: 1.1rem; font-weight: 600; margin: 0.5rem 0 0.25rem; }
.textile-preview :deep(ul) { list-style: disc; padding-left: 1.5rem; }
.textile-preview :deep(ol) { list-style: decimal; padding-left: 1.5rem; }
.textile-preview :deep(p) { margin: 0.4rem 0; }
.textile-preview :deep(pre) { background: rgb(0 0 0 / 0.06); padding: 0.5rem; border-radius: 4px; white-space: pre-wrap; }
.textile-preview :deep(a) { color: #2563eb; text-decoration: underline; }
.textile-preview :deep(.tpl-ph) { background: #fef08a; color: inherit; border-radius: 2px; padding: 0 2px; }
.textile-preview :deep(.tpl-toc) { display: inline-block; padding: 0 6px; border: 1px dashed #9ca3af; color: #6b7280; }
</style>
