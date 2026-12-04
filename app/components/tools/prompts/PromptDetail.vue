<template>
  <Dialog v-model:open="modelOpen">
    <DialogContent class="sm:max-w-[900px]">
      <template v-if="prompt">
        <!-- 头部：标题 + 操作 -->
        <DialogHeader>
          <div class="head-row">
            <DialogTitle class="title">{{ prompt.title }}</DialogTitle>
            <div v-if="loggedIn" class="head-ops">
              <Button variant="ghost" size="icon-xs" aria-label="编辑" @click="emit('edit')">
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label="删除" class="del-btn" @click="emit('remove')">
                <Trash2 />
              </Button>
            </div>
          </div>
          <DialogDescription v-if="prompt.description">{{ prompt.description }}</DialogDescription>
          <div class="meta">
            <Badge class="kind-badge">{{ KIND_LABEL[prompt.kind ?? 'prompt'] }}</Badge>
            <Badge v-for="t in prompt.tags" :key="t" variant="outline">{{ t }}</Badge>
            <span class="meta-item" :title="`收录于 ${prompt.createdAt}`">
              <Clock /> {{ prompt.updatedAt }}
            </span>
            <span class="meta-item">{{ displayContent.length }} 字符</span>
            <span v-if="isFormatted" class="meta-item fmt" title="AI 整理过格式，原文可恢复">
              <Sparkles /> 已整理
            </span>
          </div>
        </DialogHeader>

        <!-- 版本切换 + 视图 Tabs -->
        <div class="view-bar">
          <Tabs v-model="view">
            <TabsList>
              <TabsTrigger value="render">渲染</TabsTrigger>
              <TabsTrigger value="raw">原文</TabsTrigger>
            </TabsList>
          </Tabs>
          <div v-if="isFormatted" class="version-seg" role="group" aria-label="内容版本">
            <button type="button" :class="{ on: version === 'current' }" @click="version = 'current'">整理版</button>
            <button type="button" :class="{ on: version === 'original' }" @click="version = 'original'">原始版</button>
          </div>
        </div>

        <!-- 正文 -->
        <Tabs v-model="view" class="body-tabs">
          <TabsContent value="render">
            <div class="render-body prose" v-html="renderedHtml" />
          </TabsContent>
          <TabsContent value="raw">
            <pre class="raw-body">{{ displayContent }}</pre>
          </TabsContent>
        </Tabs>

        <DialogFooter class="foot">
          <Button variant="outline" size="sm" @click="copy">
            <Check v-if="copied" />
            <Copy v-else />
            {{ copied ? '已复制' : '复制' + (version === 'original' ? '原始版' : '') }}
          </Button>
          <div v-if="loggedIn" class="foot-right">
            <!-- 移入集：选择即触发（集归属变更为末位阶段） -->
            <Select v-if="groups.length" :model-value="moveValue" @update:model-value="onMoveTo">
              <SelectTrigger size="sm" class="move-trigger" aria-label="移入提示词集">
                <SelectValue placeholder="移入集…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</SelectItem>
              </SelectContent>
            </Select>
            <Button
              v-if="isFormatted"
              variant="ghost"
              size="sm"
              :disabled="busy"
              @click="emit('restore')"
            >
              <History /> 恢复原格式
            </Button>
            <Button size="sm" :disabled="busy" @click="emit('format')">
              <Loader2 v-if="formatting" class="spin" />
              <Sparkles v-else />
              {{ isFormatted ? '重新整理' : 'AI 整理格式' }}
            </Button>
          </div>
        </DialogFooter>
      </template>
    </DialogContent>
  </Dialog>
</template>

<script lang="ts" setup>
import { useUserSession } from '#imports'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Check, Clock, Copy, History, Loader2, Pencil, Sparkles, Trash2 } from '@lucide/vue'
import { renderPrompt } from '~/utils/prompt-md'
import { KIND_LABEL, type Prompt } from '~/composables/usePrompts'

/** 卡片详情弹窗：双视图（渲染/原文）+ 版本切换 + 复制；整理/恢复/编辑/删除 emit 给页面。 */

const props = defineProps<{
  prompt: Prompt | null
  /** AI 整理进行中（页面传入） */
  formatting: boolean
  /** 可移入的集列表（空 = 不显示移入入口） */
  groups: { id: number; name: string }[]
}>()

const emit = defineEmits<{
  edit: []
  remove: []
  format: []
  restore: []
  /** 移入集（页面执行 patch group_id 并跳转集详情） */
  moveTo: [groupId: number]
}>()

const modelOpen = defineModel<boolean>('open', { default: false })

/** 登录状态：访客只读（隐藏编辑 / 删除 / 移入集 / 整理按钮，复制保留）。 */
const { loggedIn } = useUserSession()

// --- 移入集（受控值恒空：选中即触发，不复位会残留显示） ---
const moveValue = ref('')

/** 选中集即通知页面（本地值保持空让 placeholder 常驻）。 */
function onMoveTo(v: string | number | boolean | Record<string, string> | undefined) {
  const id = Number(v)
  if (Number.isInteger(id) && id > 0) emit('moveTo', id)
  moveValue.value = ''
}

// --- 视图状态 ---
const view = ref<'render' | 'raw'>('render')
const version = ref<'current' | 'original'>('current')

/** 切换目标时重置视图（避免上一条的原始版/原文状态残留）。 */
watch(
  () => props.prompt?.id,
  () => {
    view.value = 'render'
    version.value = 'current'
  }
)

// --- 派生 ---
const isFormatted = computed(() => (props.prompt?.originalContent ?? '') !== '')

/** 当前查看的内容：整理版（content）或最初原文（原文已清空时防御性回退当前版）。 */
const displayContent = computed(() => {
  const p = props.prompt
  if (!p) return ''
  return version.value === 'original' && p.originalContent !== '' ? p.originalContent : p.content
})

const renderedHtml = computed(() => renderPrompt(displayContent.value))

const busy = computed(() => props.formatting)

// --- 复制 ---
const copied = ref(false)

/** 复制当前查看版本（1.6s 后反馈复位）。 */
async function copy() {
  try {
    await navigator.clipboard.writeText(displayContent.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 1600)
  } catch {
    toast.error('复制失败，请手动选择复制')
  }
}
</script>

<style scoped>
.head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  /* 右侧让位 DialogContent 自带的悬浮 X 按钮（right-4 + 32px 宽） */
  padding-right: 48px;
}
.title {
  flex: 1;
  min-width: 0;
  font-size: 18px;
  font-weight: 500;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.head-ops {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
}
.del-btn:hover {
  color: var(--destructive);
}
/* meta 行：标签 + 时间 + 字数 + 整理标记 */
.meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--n-6);
  white-space: nowrap;
}
.meta-item svg {
  width: 12px;
  height: 12px;
}
.meta-item.fmt {
  color: var(--accent);
}
/* 卡片类型标：accent-soft 底（与列表卡片同款） */
.kind-badge {
  border-color: transparent;
  background: var(--accent-soft);
  color: var(--accent);
}
/* 版本切换 + Tabs 同行 */
.view-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 4px;
}
.version-seg {
  display: inline-flex;
  border: 1px solid var(--n-3);
  border-radius: 999px;
  overflow: hidden;
}
.version-seg button {
  border: none;
  background: transparent;
  padding: 4px 12px;
  font-size: 12.5px;
  color: var(--n-7);
  cursor: pointer;
  transition: background-color var(--dur) var(--ease), color var(--dur) var(--ease);
}
.version-seg button.on {
  background: var(--accent-soft);
  color: var(--accent);
}
/* 正文区：限高内滚（渲染/原文共用节奏） */
.body-tabs {
  margin-top: 4px;
}
.render-body {
  max-height: 52vh;
  overflow-y: auto;
  padding: 4px 2px 8px;
  font-size: 14px;
}
.raw-body {
  max-height: 52vh;
  overflow-y: auto;
  margin: 0;
  padding: 14px 16px;
  background: var(--n-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
/* 底部操作行 */
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.foot-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.move-trigger {
  width: auto;
  min-width: 108px;
  height: 32px;
  font-size: 13px;
  color: var(--n-7);
}
.spin {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
