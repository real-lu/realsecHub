<template>
  <Dialog v-model:open="modelOpen">
    <DialogContent class="flex max-h-[calc(100vh-6rem)] flex-col overflow-hidden sm:max-w-[960px]">
      <DialogHeader class="shrink-0">
        <DialogTitle>{{ inGroup ? (editing ? '编辑阶段' : '添加阶段') : editing ? '编辑卡片' : '收录卡片' }}</DialogTitle>
        <DialogDescription>
          {{
            inGroup
              ? `填写本阶段名称与正文（归属「${props.group?.name}」）；AI 整理只调排版不动语义，原文自动留存。`
              : '选个类型、粘贴正文即可保存；「AI 整理格式」只调排版不动语义，原文自动留存、可撤销。'
          }}
        </DialogDescription>
      </DialogHeader>

      <div class="form">
        <!-- 类型：三选一分段控件（集内阶段固定为提示词流程，不显示） -->
        <div v-if="!inGroup" class="field">
          <span class="f-label">类型</span>
          <div class="kind-seg" role="group" aria-label="卡片类型">
            <button
              v-for="opt in KIND_OPTIONS"
              :key="opt.value"
              type="button"
              :class="{ on: form.kind === opt.value }"
              @click="form.kind = opt.value"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="field">
          <label class="f-label" for="p-title">{{ inGroup ? '阶段名 *' : '标题 *' }}</label>
          <Input
            id="p-title"
            v-model="form.title"
            :placeholder="inGroup ? '如：开发前 · 需求分析' : TITLE_PLACEHOLDER[form.kind]"
            maxlength="120"
          />
        </div>

        <!-- 描述 + 标签并排一行：压低弹窗高度（窄屏自动回落单列） -->
        <div v-if="!inGroup" class="field-row">
          <div class="field">
            <label class="f-label" for="p-desc">描述</label>
            <Input id="p-desc" v-model="form.description" placeholder="一句话说明用途（可选）" maxlength="500" />
          </div>

          <div class="field">
            <label class="f-label" for="p-tags">标签（逗号分隔）</label>
            <Input id="p-tags" v-model="form.tagsInput" list="prompt-tag-options" placeholder="如：编程, 评审" />
            <datalist id="prompt-tag-options">
              <option v-for="t in existingTags" :key="t" :value="t" />
            </datalist>
            <div v-if="formTags.length" class="form-chips">
              <span v-for="t in formTags" :key="t" class="form-chip" :class="{ new: isNewTag(t) }">
                {{ t }}<span v-if="isNewTag(t)" class="new-dot">新</span>
                <button class="chip-x" aria-label="移除标签" @click="removeFormTag(t)">×</button>
              </span>
            </div>
          </div>
        </div>

        <div class="field">
          <div class="f-head">
            <label class="f-label" for="p-content">正文 *</label>
            <div class="f-ops">
              <button v-if="adopted" type="button" class="undo-btn" @mousedown.prevent @click="undoAdopt">
                <Undo2 /> 已采用整理版 · 撤销
              </button>
              <Button
                variant="secondary"
                size="sm"
                class="ai-btn"
                :disabled="!canAnalyze"
                @mousedown.prevent
                @click="doAnalyze(true)"
              >
                <Loader2 v-if="analyzing" class="spin" />
                <Sparkles v-else />
                {{ analyzing ? '分析中' : 'AI 补全' }}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                class="ai-btn"
                :disabled="!canFormat"
                @mousedown.prevent
                @click="doFormat"
              >
                <Loader2 v-if="formatting" class="spin" />
                <Sparkles v-else />
                {{ formatting ? '整理中' : 'AI 整理格式' }}
              </Button>
            </div>
          </div>
          <Textarea
            id="p-content"
            v-model="form.content"
            rows="9"
            class="content-input"
            :placeholder="CONTENT_PLACEHOLDER[form.kind]"
          />
          <p v-if="analyzeMsg" class="f-hint" :class="{ 'f-err': analyzeErr }">{{ analyzeMsg }}</p>
          <p class="f-hint">{{ form.content.length }} 字符</p>
        </div>

        <!-- 整理预览：渲染视图 + 采用/放弃 -->
        <div v-if="preview !== null" class="preview">
          <div class="preview-head">
            <span class="preview-title"><Sparkles /> 整理版预览（语义未动）</span>
            <span class="preview-ops">
              <Button variant="ghost" size="sm" @click="preview = null">放弃</Button>
              <Button size="sm" @click="adopt">采用整理版</Button>
            </span>
          </div>
          <div class="preview-body prose" v-html="previewHtml" />
        </div>

        <div v-if="!inGroup" class="field">
          <label class="pin-row">
            <Checkbox
              :model-value="form.pinned"
              @update:model-value="(v: boolean | 'indeterminate') => (form.pinned = v === true)"
            />
            <Pin class="pin-ic" />
            {{ editing ? '置顶（保存后生效）' : '收录后置顶' }}
          </label>
        </div>
      </div>

      <DialogFooter class="shrink-0">
        <Button variant="ghost" @mousedown.prevent @click="modelOpen = false">取消</Button>
        <Button :disabled="!canSave" @mousedown.prevent @click="save">{{
          inGroup ? (editing ? '保存阶段' : '添加') : editing ? '保存修改' : '收录'
        }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Loader2, Pin, Sparkles, Undo2 } from '@lucide/vue'
import { renderPrompt } from '~/utils/prompt-md'
import { KIND_OPTIONS, type Prompt, type PromptKind } from '~/composables/usePrompts'

/** 收录/编辑卡片弹窗：纯表单组件，保存动作 emit 给页面接线。 */

const props = defineProps<{
  /** 编辑目标；null = 新增 */
  editing: Prompt | null
  existingTags: string[]
  /** 集上下文（非空 = 阶段模式：仅阶段名+正文，描述/标签/置顶挂集上不在此编辑） */
  group?: { id: number; name: string } | null
}>()

const emit = defineEmits<{
  /** 保存成功（页面负责刷新数据） */
  saved: []
}>()

/** 阶段模式标记（集上下文存在时）。 */
const inGroup = computed(() => !!props.group)

// Dialog 开关由使用方 v-model:open 控制（shadcn-nuxt 自动导入组件）
const modelOpen = defineModel<boolean>('open', { default: false })

// --- 表单状态 ---
const emptyForm = () => ({
  title: '',
  description: '',
  tagsInput: '',
  content: '',
  pinned: false,
  kind: 'prompt' as PromptKind
})
const form = ref(emptyForm())

/** 各类型的标题占位示例。 */
const TITLE_PLACEHOLDER: Record<PromptKind, string> = {
  prompt: '如：代码评审助手',
  method: '如：线上排障四步法',
  idea: '如：周报自动生成'
}

/** 各类型的正文占位示例（提示词保留 {{变量}} 提示）。 */
const CONTENT_PLACEHOLDER: Record<PromptKind, string> = {
  prompt: '粘贴提示词正文，支持 Markdown 与 {{变量}} 占位符',
  method: '粘贴经验、流程或步骤，支持 Markdown',
  idea: '随手记下这个点子，支持 Markdown'
}

// --- AI 整理状态 ---
const formatting = ref(false)
/** 整理版预览（null = 无预览） */
const preview = ref<string | null>(null)
/** 已采用整理版（保存时随 originalContent 留存原文） */
const adopted = ref(false)
/** 采用整理版前的最初正文快照 */
let snapshot = ''

// --- AI 补全状态 ---
const analyzing = ref(false)
const analyzeMsg = ref('')
const analyzeErr = ref(false)

/** 挂载即打开（父级 v-if 卸载式控制），立即重置表单。 */
watch(
  () => modelOpen.value,
  (open) => {
    if (!open) return
    formatting.value = false
    preview.value = null
    adopted.value = false
    snapshot = ''
    analyzing.value = false
    analyzeMsg.value = ''
    analyzeErr.value = false
    form.value = props.editing
      ? {
          title: props.editing.title,
          description: props.editing.description,
          tagsInput: props.editing.tags.join(', '),
          content: props.editing.content,
          pinned: props.editing.pinned,
          // 旧数据没有类型时回落提示词
          kind: props.editing.kind ?? 'prompt'
        }
      : emptyForm()
  },
  { immediate: true }
)

// --- 派生 ---
const formTags = computed(() =>
  form.value.tagsInput.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
)

const isNewTag = (t: string) => !props.existingTags.some((e) => e.toLowerCase() === t.toLowerCase())

const canFormat = computed(() => form.value.content.trim() !== '' && !formatting.value)

const canAnalyze = computed(() => form.value.content.trim() !== '' && !analyzing.value)

const canSave = computed(
  () => form.value.title.trim() !== '' && form.value.content.trim() !== '' && !formatting.value && !analyzing.value
)

/** 预览渲染 HTML（消毒 + {{变量}} 高亮）。 */
const previewHtml = computed(() => (preview.value === null ? '' : renderPrompt(preview.value)))

// --- 动作 ---
/** 调无状态分析端点拿标题/描述/标签建议（overwrite=true 全量覆盖，false 只填空字段）。 */
async function doAnalyze(overwrite: boolean) {
  if (!canAnalyze.value) return
  const content = form.value.content
  analyzing.value = true
  analyzeMsg.value = ''
  analyzeErr.value = false
  try {
    const res = await $fetch<{ title: string; description: string; tags: string[] }>(
      '/api/tools/prompts/analyze',
      { method: 'POST', body: { content, kind: form.value.kind } }
    )
    if (res.title && (overwrite || !form.value.title.trim())) form.value.title = res.title
    // 阶段模式只要阶段名；散提示词模式补全描述/标签
    if (!inGroup.value) {
      if (res.description && (overwrite || !form.value.description.trim())) form.value.description = res.description
      if (res.tags.length && (overwrite || !formTags.value.length)) {
        form.value.tagsInput = res.tags.join(', ')
      }
    }
    const filled = [res.title, res.description, res.tags.length ? res.tags.join('/') : ''].filter(Boolean)
    analyzeMsg.value = filled.length ? `AI 已补全：${filled.join(' · ')}` : 'AI 没有识别出可靠信息，请手动填写'
  } catch (e: unknown) {
    const m = e as { data?: { statusMessage?: string }; message?: string }
    analyzeMsg.value = m?.data?.statusMessage ?? m?.message ?? '分析失败，可手动填写或重试'
    analyzeErr.value = true
  } finally {
    analyzing.value = false
  }
}

/** 调无状态整理端点拿整理版（不落库）。 */
async function doFormat() {
  if (!canFormat.value) return
  formatting.value = true
  try {
    const res = await $fetch<{ formatted: string }>('/api/tools/prompts/format', {
      method: 'POST',
      body: { content: form.value.content }
    })
    preview.value = res.formatted
  } catch (e: unknown) {
    const m = e as { data?: { statusMessage?: string }; message?: string }
    toast.error(m?.data?.statusMessage ?? m?.message ?? '整理失败，请重试')
  } finally {
    formatting.value = false
  }
}

/** 采用整理版：正文替换，原文快照只在首次采用时记（再整理不丢最初原文）。 */
function adopt() {
  if (preview.value === null) return
  if (!adopted.value) snapshot = form.value.content
  form.value.content = preview.value
  adopted.value = true
  preview.value = null
}

/** 撤销整理：正文还原为最初原文。 */
function undoAdopt() {
  if (!adopted.value) return
  form.value.content = snapshot
  adopted.value = false
  snapshot = ''
}

/** 移除表单里的一个标签。 */
function removeFormTag(t: string) {
  form.value.tagsInput = formTags.value.filter((x) => x !== t).join(', ')
}

/** 保存：新增 POST / 编辑 PATCH（成功后 emit 让页面刷新列表）。 */
async function save() {
  if (!canSave.value) return
  const body = {
    title: form.value.title.trim(),
    content: form.value.content,
    // 仅本次会话采用过整理才带原文（编辑已整理过的记录不带，服务端不动已有原文）
    ...(adopted.value ? { originalContent: snapshot } : {}),
    // 阶段模式：描述/标签/置顶挂集上，不随阶段保存（编辑时省略 = 不改动已有值）
    ...(inGroup.value
      ? {}
      : {
          description: form.value.description.trim(),
          tags: formTags.value,
          pinned: form.value.pinned,
          kind: form.value.kind
        }),
    // 新增阶段带集归属（追加末位）
    ...(inGroup.value && !props.editing ? { groupId: props.group!.id } : {})
  }
  try {
    if (props.editing) {
      await $fetch(`/api/tools/prompts/${props.editing.id}`, { method: 'PATCH', body })
      toast.success(inGroup.value ? '已保存阶段' : '已保存修改')
    } else {
      await $fetch('/api/tools/prompts', { method: 'POST', body })
      toast.success(inGroup.value ? '已添加阶段' : '已收录')
    }
    modelOpen.value = false
    emit('saved')
  } catch (e: unknown) {
    const m = e as { data?: { statusMessage?: string }; message?: string }
    toast.error(m?.data?.statusMessage ?? m?.message ?? '保存失败，请重试')
  }
}
</script>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 2px;
  /* 弹窗限高时表单区独立滚动，Header/Footer 常驻 */
  min-height: 0;
  flex: 1;
  overflow-y: auto;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
/* 描述 + 标签并排（sm 起两列；间距与表单纵向 gap 一致） */
.field-row {
  display: grid;
  gap: 14px;
}
@media (min-width: 640px) {
  .field-row {
    grid-template-columns: 1fr 1fr;
  }
}
.f-label {
  font-size: 12.5px;
  color: var(--n-7);
}
.f-hint {
  font-size: 12px;
  color: var(--n-6);
}
.f-err {
  color: var(--destructive);
}
.f-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.f-ops {
  display: flex;
  align-items: center;
  gap: 8px;
}
/* 正文输入：等宽字体（提示词的代码感） */
.content-input {
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 1.65;
  min-height: 190px;
}
.ai-btn {
  white-space: nowrap;
}
.spin {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.undo-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  padding: 0;
  font-size: 12.5px;
  color: var(--accent);
  cursor: pointer;
}
.undo-btn svg {
  width: 13px;
  height: 13px;
}
.undo-btn:hover {
  color: var(--accent-hover);
}
/* 整理预览：accent 左杠 + n-1 底，渲染区限高内滚 */
.preview {
  border: 1px solid var(--border);
  border-left: 3px solid var(--accent);
  border-radius: var(--radius-md);
  background: var(--n-1);
  overflow: hidden;
}
.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
}
.preview-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--accent);
}
.preview-title svg {
  width: 13px;
  height: 13px;
}
.preview-ops {
  display: flex;
  gap: 6px;
}
.preview-body {
  padding: 12px 14px;
  max-height: 280px;
  overflow-y: auto;
  font-size: 14px;
}
.form-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}
.form-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 10px;
  font-size: 12.5px;
  border-radius: 999px;
  border: 1px solid var(--n-3);
  color: var(--n-8);
  background: var(--n-2);
}
.form-chip.new {
  border-color: var(--accent);
}
.new-dot {
  font-size: 10.5px;
  color: var(--accent);
}
.chip-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--n-6);
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
}
.chip-x:hover {
  background: var(--n-4);
  color: var(--n-9);
}
.pin-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 13px;
  color: var(--foreground);
}
.pin-ic {
  width: 14px;
  height: 14px;
  opacity: 0.7;
}

/* 类型分段控件：胶囊三选一（选中 accent-soft 底） */
.kind-seg {
  display: inline-flex;
  align-self: flex-start;
  border: 1px solid var(--n-3);
  border-radius: 999px;
  overflow: hidden;
}
.kind-seg button {
  border: none;
  background: transparent;
  padding: 5px 16px;
  font-size: 13px;
  color: var(--n-7);
  cursor: pointer;
  transition: background-color var(--dur) var(--ease), color var(--dur) var(--ease);
}
.kind-seg button:hover {
  color: var(--n-10);
}
.kind-seg button.on {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 500;
}
</style>
