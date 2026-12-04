<template>
  <!-- 收录文章：网址 / 粘贴文本 / 上传文件 三入口，共用 NDJSON 步骤日志与翻译开关 -->
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>收录文章</DialogTitle>
        <DialogDescription>
          贴网址、粘内容、传文件三种方式都行；英文自动翻译为中文，长文可能需要 1-3 分钟。
          GitHub 文件页自动转原文，PDF 上限 10MB；登录墙 / 纯 JS 渲染的页面抓不到正文。
        </DialogDescription>
      </DialogHeader>
      <Tabs v-model="importTab" default-value="url">
        <TabsList class="grid w-full grid-cols-3">
          <TabsTrigger value="url">网址</TabsTrigger>
          <TabsTrigger value="paste">粘贴文本</TabsTrigger>
          <TabsTrigger value="file">上传文件</TabsTrigger>
        </TabsList>
        <TabsContent value="url" class="import-form">
          <Input
            v-model="importUrl"
            placeholder="https://example.com/article"
            @keyup.enter="submitImport"
          />
        </TabsContent>
        <TabsContent value="paste" class="import-form">
          <Input v-model="pasteTitle" placeholder="标题（不填自动取首个 # 标题）" />
          <Textarea
            v-model="pasteContent"
            class="paste-box"
            placeholder="把 Markdown / 文章内容粘贴到这里…内容多时可在此区域内滚动"
          />
          <p class="paste-count">{{ pasteContent.length.toLocaleString() }} 字符</p>
        </TabsContent>
        <TabsContent value="file" class="import-form">
          <input
            ref="fileEl"
            type="file"
            accept=".md,.markdown,.txt,.pdf"
            class="file-hidden"
            @change="onFileChosen"
          />
          <Button variant="outline" class="w-full" @click="fileEl?.click()">
            <Upload style="width: 14px; height: 14px" /> 选择文件（.md / .txt / .pdf）
          </Button>
          <p v-if="fileInfo" class="file-info">{{ fileInfo }}</p>
        </TabsContent>
      </Tabs>
      <label class="tr-label">
        <Checkbox v-model="importTranslate" />
        <span>英文自动翻译为中文（中文文章自动跳过）</span>
      </label>
      <div v-if="steps.length" ref="logEl" class="import-log">
        <div
          v-for="(s, i) in steps"
          :key="i"
          class="import-log-line"
          :class="{ 'is-err': s.level === 'error' }"
        >
          <span class="import-log-mark" :class="{ 'is-run': isRunning(i, s) }">{{ markOf(i, s) }}</span>
          <span class="import-log-text">{{ s.text }}</span>
          <span v-if="s.progress" class="import-log-progress">{{ s.progress }}</span>
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" @click="cancelImport">取消</Button>
        <Button :disabled="!canSubmit || importing" @click="submitImport">
          <Loader2 v-if="importing" class="btn-spin" />
          {{ importing ? '收录中…' : '收录' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { navigateTo } from '#imports'
import { Loader2, Upload } from '@lucide/vue'
import { toast } from 'vue-sonner'

/** 弹层开关（v-model:open）；收录成功后抛 imported 让列表刷新。 */
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ imported: [] }>()

const importUrl = ref('')
const pasteTitle = ref('')
const pasteContent = ref('')
const fileData = ref<File | null>(null)
const fileInfo = ref('')
const fileEl = ref<HTMLInputElement | null>(null)
const importTab = ref('url')
const importTranslate = ref(true)
const importing = ref(false)

/** 当前页签是否可提交。 */
const canSubmit = computed(() => {
  if (importTab.value === 'url') return !!importUrl.value.trim()
  if (importTab.value === 'paste') return !!pasteContent.value.trim()
  return !!fileData.value
})

/** 收录步骤行（后端 NDJSON 事件的前端形态）。 */
interface StepRow {
  phase: string
  text: string
  progress?: string
  level?: 'error'
  result?: { slug: string; title: string; notice: string; seconds: number }
}
const steps = ref<StepRow[]>([])
const logEl = ref<HTMLElement | null>(null)

/** 行状态符：错误 ×、运行中 ↻、完成 ✓。 */
function markOf(i: number, s: StepRow) {
  if (s.level === 'error' || s.phase === 'error') return '×'
  return i === steps.value.length - 1 && s.phase !== 'done' ? '↻' : '✓'
}

/** 是否运行中（末行且未完结）。 */
function isRunning(i: number, s: StepRow) {
  return i === steps.value.length - 1 && s.phase !== 'done' && s.level !== 'error' && s.phase !== 'error'
}

/** 推进步骤：translate 阶段原地更新末行（进度递增），其余新增；随后滚到底部。 */
function pushStep(s: StepRow) {
  const last = steps.value[steps.value.length - 1]
  if (s.phase === 'translate' && last?.phase === 'translate') {
    last.text = s.text
    last.progress = s.progress
  } else {
    steps.value.push(s)
  }
  nextTick(() => {
    if (logEl.value) logEl.value.scrollTop = logEl.value.scrollHeight
  })
}

/** 选中文件：.md/.txt 读文本转粘贴页签预览，.pdf 留待上传。 */
async function onFileChosen(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  if (/\.pdf$/i.test(f.name)) {
    fileData.value = f
    fileInfo.value = `${f.name} · ${(f.size / 1024 / 1024).toFixed(1)}MB`
  } else {
    pasteContent.value = await f.text()
    pasteTitle.value = f.name.replace(/\.(md|markdown|txt)$/i, '')
    fileData.value = null
    fileInfo.value = ''
    importTab.value = 'paste'
    toast.success('文件已读入粘贴区，确认内容后点收录')
  }
  e.target.value = '' // 允许重复选同一文件
}

/** 执行收录：按当前页签构造请求，读 NDJSON 步骤流推进日志，成功后跳新文章；取消时中止请求且不跳转。 */
let importAbort: AbortController | null = null
async function submitImport() {
  if (importing.value) return
  const tab = importTab.value
  let endpoint = '/api/docs/import'
  let init: RequestInit
  if (tab === 'url') {
    const url = importUrl.value.trim()
    if (!url) return
    init = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, translate: importTranslate.value })
    }
  } else if (tab === 'paste') {
    if (!pasteContent.value.trim()) return
    endpoint = '/api/docs/import-text'
    init = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: pasteContent.value,
        title: pasteTitle.value,
        translate: importTranslate.value
      })
    }
  } else {
    if (!fileData.value) return
    endpoint = '/api/docs/import-file'
    const fd = new FormData()
    fd.append('file', fileData.value)
    fd.append('translate', String(importTranslate.value))
    init = { method: 'POST', body: fd }
  }
  importing.value = true
  steps.value = []
  importAbort = new AbortController()
  init.signal = importAbort.signal
  let done: StepRow['result'] | null = null
  try {
    const res = await fetch(endpoint, init)
    if (!res.ok || !res.body) {
      let msg = `请求失败（${res.status}）`
      try {
        const j = await res.json()
        if (j?.statusMessage) msg = j.statusMessage
      } catch {}
      throw new Error(msg)
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buf = ''
    let errText = ''
    for (;;) {
      const { value, done: over } = await reader.read()
      if (over) break
      buf += decoder.decode(value, { stream: true })
      const lines = buf.split('\n')
      buf = lines.pop() || ''
      for (const line of lines) {
        if (!line.trim()) continue
        const s = JSON.parse(line) as StepRow
        if (s.phase === 'done') done = s.result ?? null
        else if (s.phase === 'error') errText = s.text
        pushStep(s)
      }
    }
    if (!done) {
      toast.error(errText || '收录失败了，稍后再试')
      return
    }
    if (done.notice) toast.warning(done.notice)
    else toast.success(`已收录《${done.title}》`)
    emit('imported')
    resetImportForm()
    setTimeout(() => {
      if (!importAbort?.signal.aborted) navigateTo(`/blog/${done!.slug}`) // 取消后不再强制跳页
    }, 600) // 留一瞬让日志走完
  } catch (e: unknown) {
    if (importAbort?.signal.aborted) return // 用户取消，静默收场
    const m = e as { data?: { statusMessage?: string }; message?: string }
    toast.error(m?.data?.statusMessage ?? m?.message ?? '收录失败了，稍后再试')
  } finally {
    importing.value = false
  }
}

/** 关闭收录弹层；正在收录时同时中止请求与跳转。 */
function cancelImport() {
  open.value = false
  if (importing.value) importAbort?.abort()
}

/** Dialog 的 esc/遮罩关闭走同一套中止逻辑。 */
function onOpenChange(v: boolean) {
  open.value = v
  if (!v && importing.value) importAbort?.abort()
}

/** 收录成功后清空三个页签的输入。 */
function resetImportForm() {
  importUrl.value = ''
  pasteTitle.value = ''
  pasteContent.value = ''
  fileData.value = null
  fileInfo.value = ''
}
</script>

<style scoped>
.import-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
/* 粘贴区：内容过多时区域内滚动 */
.paste-box {
  min-height: 160px;
  max-height: 300px;
  overflow-y: auto;
}
.paste-count {
  align-self: flex-end;
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-6);
  font-variant-numeric: tabular-nums;
}
.file-hidden {
  display: none;
}
.file-info {
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-7);
}
/* 执行步骤日志（终端风） */
.import-log {
  background: var(--n-2);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 10px 12px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.8;
  max-height: 180px;
  overflow-y: auto;
}
.import-log-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.import-log-mark {
  flex: none;
  color: var(--accent);
}
.import-log-mark.is-run {
  color: var(--n-6);
  animation: import-spin 1.2s linear infinite;
}
.import-log-line.is-err .import-log-mark,
.import-log-line.is-err .import-log-text {
  color: var(--destructive);
}
.import-log-text {
  color: var(--n-8);
}
.import-log-progress {
  margin-left: auto;
  color: var(--n-6);
  font-variant-numeric: tabular-nums;
}
.tr-label {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 13px;
  color: var(--n-7);
  cursor: pointer;
}
.btn-spin {
  width: 14px;
  height: 14px;
  animation: import-spin 1s linear infinite;
}
@keyframes import-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
