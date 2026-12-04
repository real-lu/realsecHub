<template>
  <Dialog v-model:open="modelOpen">
    <DialogContent class="sm:max-w-[900px]">
      <template v-if="group">
        <!-- 头部：集名 + 元信息 + 操作 -->
        <DialogHeader>
          <div class="head-row">
            <DialogTitle class="title"><Layers class="title-ic" /> {{ group.name }}</DialogTitle>
            <div v-if="loggedIn" class="head-ops">
              <Button variant="ghost" size="icon-xs" aria-label="编辑集信息" @click="emit('editGroup')">
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label="删除集" class="del-btn" @click="emit('removeGroup')">
                <Trash2 />
              </Button>
            </div>
          </div>
          <DialogDescription v-if="group.description">{{ group.description }}</DialogDescription>
          <div class="meta">
            <Badge v-for="t in group.tags" :key="t" variant="outline">{{ t }}</Badge>
            <span class="meta-item">{{ stages.length }} 个阶段</span>
          </div>
        </DialogHeader>

        <!-- 阶段列表（纵向分段） -->
        <div v-if="stages.length" class="stages">
          <section v-for="(p, i) in stages" :key="p.id" class="stage">
            <div class="stage-head">
              <span class="stage-no">{{ i + 1 }}</span>
              <span class="stage-title">{{ p.title }}</span>
              <Tooltip v-if="p.originalContent">
                <TooltipTrigger as-child>
                  <span class="stage-fmt"><Sparkles /></span>
                </TooltipTrigger>
                <TooltipContent>AI 整理过格式，原文可恢复</TooltipContent>
              </Tooltip>
              <div v-if="loggedIn" class="stage-ops">
                <Button variant="ghost" size="icon-xs" :aria-label="`编辑阶段 ${p.title}`" @click="emit('editStage', p)">
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  :aria-label="`上移 ${p.title}`"
                  :disabled="i === 0"
                  @click="emit('moveStage', p, -1)"
                >
                  <ChevronUp />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  :aria-label="`下移 ${p.title}`"
                  :disabled="i === stages.length - 1"
                  @click="emit('moveStage', p, 1)"
                >
                  <ChevronDown />
                </Button>
                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button variant="ghost" size="icon-xs" :aria-label="`移出集 ${p.title}`" @click="emit('detachStage', p)">
                      <LogOut />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>移出后变回散提示词</TooltipContent>
                </Tooltip>
                <Button variant="ghost" size="icon-xs" :aria-label="`删除阶段 ${p.title}`" class="del-btn" @click="emit('removeStage', p)">
                  <Trash2 />
                </Button>
              </div>
            </div>

            <div class="stage-body prose" v-html="rendered(p)" />

            <div class="stage-foot">
              <Button variant="outline" size="sm" @click="copyStage(p)">
                <Check v-if="copiedId === p.id" />
                <Copy v-else />
                {{ copiedId === p.id ? '已复制' : '复制' + (showOriginal(p) ? '原始版' : '') }}
              </Button>
              <div class="stage-foot-right">
                <div v-if="p.originalContent" class="version-seg" role="group" :aria-label="`${p.title} 内容版本`">
                  <button type="button" :class="{ on: !showOriginal(p) }" @click="setVersion(p, 'current')">整理版</button>
                  <button type="button" :class="{ on: showOriginal(p) }" @click="setVersion(p, 'original')">原始版</button>
                </div>
                <Button v-if="loggedIn && p.originalContent" variant="ghost" size="sm" :disabled="busyId !== null" @click="emit('restoreStage', p)">
                  <History /> 恢复原格式
                </Button>
                <Button v-if="loggedIn" size="sm" :disabled="busyId !== null" @click="emit('formatStage', p)">
                  <Loader2 v-if="busyId === p.id" class="spin" />
                  <Sparkles v-else />
                  {{ p.originalContent ? '重新整理' : 'AI 整理格式' }}
                </Button>
              </div>
            </div>
          </section>
        </div>

        <!-- 空集引导 -->
        <div v-else class="stage-empty">
          <p class="stage-empty-text">还没有阶段，点下方「添加阶段」开始（如：开发前 → 开发中 → 开发后）。</p>
        </div>

        <DialogFooter class="foot">
          <Button variant="outline" size="sm" :disabled="!stages.length" @click="copyAll">
            <Check v-if="copiedAll" />
            <Copy v-else />
            {{ copiedAll ? '已复制整集' : '复制整集' }}
          </Button>
          <Button v-if="loggedIn" size="sm" @click="emit('addStage')">
            <Plus /> 添加阶段
          </Button>
        </DialogFooter>
      </template>
    </DialogContent>
  </Dialog>
</template>

<script lang="ts" setup>
import { useUserSession } from '#imports'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { Check, ChevronDown, ChevronUp, Copy, History, Layers, Loader2, LogOut, Pencil, Plus, Sparkles, Trash2 } from '@lucide/vue'
import { renderPrompt } from '~/utils/prompt-md'
import type { Prompt, PromptGroup } from '~/composables/usePrompts'

/** 集详情弹窗：纵向分段展示各阶段（渲染/版本切换/复制/整理/排序/移出），动作全部 emit 给页面。 */

/** 登录状态：访客只读（隐藏集与阶段的编辑类按钮，复制与版本切换保留）。 */
const { loggedIn } = useUserSession()

const props = defineProps<{
  group: PromptGroup | null
  /** 集内阶段（页面已按 stageOrder 排序） */
  stages: Prompt[]
  /** 整理/恢复进行中的阶段 id（页面传入，null = 空闲） */
  busyId: number | null
}>()

const emit = defineEmits<{
  editGroup: []
  removeGroup: []
  addStage: []
  editStage: [p: Prompt]
  removeStage: [p: Prompt]
  moveStage: [p: Prompt, dir: -1 | 1]
  formatStage: [p: Prompt]
  restoreStage: [p: Prompt]
  detachStage: [p: Prompt]
}>()

const modelOpen = defineModel<boolean>('open', { default: false })

// --- 每段独立的版本视图（current=整理版 / original=最初原文） ---
const stageVersion = ref<Record<number, 'current' | 'original'>>({})

function showOriginal(p: Prompt): boolean {
  // 原文已不存在（恢复原格式后）时防御性回退当前版，避免版本状态残留渲染空正文
  return stageVersion.value[p.id] === 'original' && p.originalContent !== ''
}

function setVersion(p: Prompt, v: 'current' | 'original') {
  stageVersion.value[p.id] = v
}

/** 段渲染 HTML（按版本取文 + 消毒 + {{变量}} 高亮）。 */
function rendered(p: Prompt): string {
  return renderPrompt(showOriginal(p) ? p.originalContent : p.content)
}

// --- 复制 ---
const copiedId = ref<number | null>(null)
const copiedAll = ref(false)

/** 复制单个阶段当前查看版本（1.6s 后反馈复位）。 */
async function copyStage(p: Prompt) {
  try {
    await navigator.clipboard.writeText(showOriginal(p) ? p.originalContent : p.content)
    copiedId.value = p.id
    setTimeout(() => (copiedId.value = null), 1600)
  } catch {
    toast.error('复制失败，请手动选择复制')
  }
}

/** 复制整集：按「## 阶段名」拼接各阶段当前生效正文。 */
async function copyAll() {
  try {
    const text = props.stages.map((p) => `## ${p.title}\n\n${p.content}`).join('\n\n')
    await navigator.clipboard.writeText(text)
    copiedAll.value = true
    setTimeout(() => (copiedAll.value = false), 1600)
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
  display: inline-flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
  overflow: hidden;
}
.title-ic {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  color: var(--accent);
}
.head-ops {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
}
.del-btn:hover {
  color: var(--destructive);
}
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
/* 阶段列表 */
.stages {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: 56vh;
  overflow-y: auto;
  margin-top: 6px;
  padding: 2px;
}
.stage {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--n-1);
  overflow: hidden;
}
.stage-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
}
.stage-no {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11.5px;
  font-weight: 600;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}
.stage-title {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  font-size: 14px;
  color: var(--n-10);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stage-fmt {
  display: inline-flex;
  flex-shrink: 0;
  color: var(--accent);
  opacity: 0.85;
}
.stage-fmt svg {
  width: 13px;
  height: 13px;
}
.stage-ops {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
}
.stage-body {
  padding: 12px 14px;
  font-size: 13.5px;
  max-height: 240px;
  overflow-y: auto;
}
.stage-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--border);
}
.stage-foot-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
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
.stage-empty {
  text-align: center;
  padding: 40px 0;
}
.stage-empty-text {
  color: var(--n-6);
  font-size: 13.5px;
}
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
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
