<template>
  <section>
    <div class="grid">
      <!-- 左：倒入待办 -->
      <Card class="input-card gap-0 p-4">
      <h2 class="sec-title">倒入待办</h2>
      <p class="sec-hint">一行一件，可以带时间和轻重，例如「9:00 晨会，必须参加」</p>
      <Textarea
        v-model="rawText"
        rows="8"
        placeholder="把脑子里的事倒进来…&#10;9:00 晨会&#10;下午回复客户邮件&#10;晚上健身半小时"
      />
      <VoiceMicButton class="mt-3" @transcript="appendVoice" />
      <Button class="mt-3 w-full" :disabled="!rawText.trim() || parsing" @click="generatePlan()">
        {{ parsing ? '整理中…' : '生成今日计划' }}
      </Button>

      <div class="manual">
        <Input v-model="manualName" placeholder="也可以直接加一条" @keydown.enter="addOne" />
        <Button variant="secondary" size="sm" :disabled="!manualName.trim()" @click="addOne">
          添加
        </Button>
      </div>
    </Card>

    <!-- 右：今日列表 -->
    <Card class="list-card gap-0 p-4">
      <header class="progress-head">
        <div class="progress-meta">
          <span class="count">{{ doneCount }}/{{ tasks.length }} 已完成</span>
          <div class="meta-right">
            <Button
              variant="outline"
              size="sm"
              class="enhance-btn"
              :disabled="!tasks.length || enhancing"
              title="让 AI 为任务补时间段、轻重、分类"
              @click="enhancePlan()"
            >
              <Loader2 v-if="enhancing" class="btn-spin" />
              {{ enhancing ? '整理中…' : 'AI 整理' }}
            </Button>
            <span class="pct">{{ pct }}%</span>
          </div>
        </div>
        <Progress :model-value="pct" class="h-1.5" />
      </header>

      <p v-if="!tasks.length" class="empty">
        ☀️ 今天还没有计划。<br />
        在左边粘贴待办生成，或直接添加一条，从一件小事开始。
      </p>

      <TransitionGroup v-else tag="ul" name="list" class="task-list">
        <li
          v-for="t in tasks"
          :key="t.id"
          class="task"
          :class="{ done: t.done, dragover: overId === t.id && dragId !== t.id }"
          draggable="true"
          @dragstart="onDragStart(t)"
          @dragover.prevent="onDragOver(t)"
          @drop.prevent="onDrop(t)"
          @dragend="onDragEnd"
        >
          <Checkbox
            :model-value="t.done"
            class="check"
            :aria-label="t.done ? '标记未完成' : '标记完成'"
            @update:model-value="toggleTask(t)"
          />

          <div class="body">
            <Input
              v-if="editingId === t.id"
              v-model="editName"
              :ref="focusEl"
              class="edit-input"
              @keydown.enter="saveEdit(t)"
              @keydown.esc="cancelEdit"
            />
            <template v-else>
              <span class="name" title="双击可改名" @dblclick="startEdit(t)">{{ t.name }}</span>
              <div v-if="metaOf(t).length" class="meta">
                <Badge v-for="m in metaOf(t)" :key="m.label" variant="outline" :class="m.cls">
                  {{ m.label }}
                </Badge>
              </div>
            </template>
          </div>

          <div class="ops">
            <template v-if="editingId === t.id">
              <Button variant="ghost" size="xs" class="op" @click="saveEdit(t)">保存</Button>
              <Button variant="ghost" size="xs" class="op" @click="cancelEdit">取消</Button>
            </template>
            <template v-else>
              <Button variant="ghost" size="xs" class="op" @click="startEdit(t)">编辑</Button>
              <Button
                v-if="!t.done"
                variant="ghost"
                size="xs"
                class="op"
                @click="postponeTask(t)"
              >
                顺延
              </Button>
            </template>
            <Button variant="ghost" size="xs" class="op del" @click="removeTask(t)">删除</Button>
          </div>
        </li>
      </TransitionGroup>

      <!-- 已顺延到明天：误点可挪回 -->
      <div v-if="postponedList.length" class="pp-zone">
        <div class="pp-head">
          <span class="pp-title">已顺延到明天 · {{ postponedList.length }} 项</span>
          <span class="pp-hint">手滑了？随时挪回</span>
        </div>
        <ul class="pp-list">
          <li v-for="t in postponedList" :key="t.id" class="pp-item">
            <span class="pp-name">{{ t.name }}</span>
            <Button variant="ghost" size="xs" class="pp-back" @click="restore(t)">挪回</Button>
          </li>
        </ul>
      </div>
    </Card>
    </div>

    <!-- 过期未完成：捞回来做或清掉 -->
    <Card v-if="overdueTasks.length" class="overdue gap-0 p-4">
      <header class="od-head">
        <h2 class="sec-title">过期未完成 · {{ overdueTasks.length }} 项</h2>
        <span class="od-hint">拖下来的事，捞一件是一件</span>
      </header>

      <ul class="task-list">
        <li v-for="t in shownOverdue" :key="t.id" class="task">
          <Checkbox
            :model-value="false"
            class="check"
            aria-label="补勾完成"
            @update:model-value="completeOverdue(t)"
          />
          <div class="body">
            <span class="name">{{ t.name }}</span>
          </div>
          <Badge variant="outline" class="od-date">{{ t.date.slice(5) }}</Badge>
          <div class="ops">
            <Button variant="ghost" size="xs" class="op" @click="postponeTask(t, todayDate)">
              移到今天
            </Button>
            <Button
              variant="ghost"
              size="xs"
              class="op del"
              aria-label="删除过期任务"
              @click="removeOverdue(t)"
            >
              删除
            </Button>
          </div>
        </li>
      </ul>

      <Button
        v-if="overdueTasks.length > 5"
        variant="ghost"
        size="sm"
        class="od-more"
        @click="overdueExpanded = !overdueExpanded"
      >
        {{ overdueExpanded ? '收起' : `显示全部 ${overdueTasks.length} 条` }}
      </Button>
    </Card>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Loader2 } from '@lucide/vue'
import { type Task } from '~/composables/useDailyPlan'
import { useDailyPlan } from '~/composables/useDailyPlan'

const {
  todayDate,
  rawText,
  tasks,
  parsing,
  enhancing,
  generatePlan,
  enhancePlan,
  addManualTask,
  toggleTask,
  renameTask,
  removeTask,
  saveOrder,
  postponeTask,
  overdueTasks,
  overdueExpanded,
  completeOverdue,
  removeOverdue,
  postponedList,
  restore
} = useDailyPlan()

// 过期任务默认展示 5 条，其余展开后显示
const shownOverdue = computed(() =>
  overdueExpanded.value ? overdueTasks.value : overdueTasks.value.slice(0, 5)
)

// --- 进度 ---
const doneCount = computed(() => tasks.value.filter((t) => t.done).length)
const pct = computed(() =>
  tasks.value.length ? Math.round((doneCount.value / tasks.value.length) * 100) : 0
)

// --- 语音输入 ---
/** 语音转写结果按行追加（一行一件待办），与手写粘贴格式保持一致。 */
function appendVoice(text: string) {
  const t = text.trim()
  if (!t) return
  rawText.value = rawText.value.trim() ? `${rawText.value.trimEnd()}\n${t}` : t
}

// --- 手动单条 ---
const manualName = ref('')
/** 手动追加一条今日任务。 */
async function addOne() {
  if (!manualName.value.trim()) return
  try {
    await addManualTask(manualName.value)
    manualName.value = ''
  } catch {
    // 提示已由 api 出口给出
  }
}

// --- 徽标（顺延 / 时间段 / 优先级 / 分类） ---
const PRIORITY_LABEL: Record<string, string> = { high: '高', medium: '中', low: '低' }
const CATEGORY_LABEL: Record<string, string> = { work: '工作', study: '学习', life: '生活' }

/** 任务元信息标签（时间段/优先级/分类，样式随级别）。 */
function metaOf(t: Task): { label: string; cls?: string }[] {
  const out: { label: string; cls?: string }[] = []
  if (t.postponed) out.push({ label: '顺延', cls: 'badge-postponed' })
  if (t.timeSlot) out.push({ label: t.timeSlot })
  if (t.priority && PRIORITY_LABEL[t.priority]) {
    out.push({ label: PRIORITY_LABEL[t.priority]!, cls: t.priority === 'high' ? 'badge-high' : undefined })
  }
  if (t.category && CATEGORY_LABEL[t.category]) out.push({ label: CATEGORY_LABEL[t.category]! })
  return out
}

// --- 行内编辑 ---
const editingId = ref<number | null>(null)
const editName = ref('')

// 动态插入的输入框自动聚焦（组件实例的 $el 才是真实 input）
const focusEl = (el: unknown) => {
  const e = (el as { $el?: HTMLInputElement })?.$el ?? (el as HTMLInputElement | null)
  e?.focus?.()
}

/** 进入任务编辑态。 */
function startEdit(t: Task) {
  editingId.value = t.id
  editName.value = t.name
}
/** 取消编辑。 */
function cancelEdit() {
  editingId.value = null
}
/** 保存任务编辑。 */
async function saveEdit(t: Task) {
  try {
    await renameTask(t, editName.value)
  } finally {
    editingId.value = null
  }
}

// --- 拖拽排序 ---
const dragId = ref<number | null>(null)
const overId = ref<number | null>(null)

/** 原生拖拽四件套：dragstart 记起点、dragover 标记落点、drop 交给 saveOrder、dragend 清状态。 */
function onDragStart(t: Task) {
  dragId.value = t.id
}
function onDragOver(t: Task) {
  overId.value = t.id
}
/** 落下时按起止位置重排并持久化。 */
function onDrop(t: Task) {
  const from = dragId.value
  if (from == null || from === t.id) return
  const ids = tasks.value.map((x) => x.id)
  ids.splice(ids.indexOf(from), 1)
  ids.splice(ids.indexOf(t.id), 0, from)
  saveOrder(ids)
}
/** 拖拽结束清空起止标记。 */
function onDragEnd() {
  dragId.value = null
  overId.value = null
}
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 18px;
}
@media (min-width: 900px) {
  .grid {
    grid-template-columns: 380px 1fr;
    align-items: start;
  }
}

/* 左卡 */
.sec-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 500;
  color: var(--n-10);
}
.sec-hint {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-6);
}
.manual {
  display: flex;
  gap: 8px;
  margin-top: 12px;
  align-items: center;
}
.manual > :first-child {
  flex: 1;
}

/* 进度 */
.progress-head {
  margin-bottom: 6px;
}
.progress-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.meta-right {
  display: flex;
  gap: 10px;
  align-items: center;
}
.enhance-btn {
  height: 26px;
  padding: 0 10px;
  font-size: 12px;
}
.btn-spin {
  width: 12px;
  height: 12px;
  animation: plan-spin 1s linear infinite;
}
@keyframes plan-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .btn-spin {
    animation: none;
  }
}
.count {
  font-size: 13px;
  color: var(--n-7);
}
.pct {
  font-size: 18px;
  font-weight: 500;
  color: var(--n-10);
  font-variant-numeric: tabular-nums;
}

/* 空状态 */
.empty {
  text-align: center;
  color: var(--n-6);
  font-size: 13px;
  line-height: 2;
  padding: 44px 0;
  margin: 0;
}

/* 任务行 */
.task-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.task {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 2px;
  border-bottom: 1px solid var(--border);
  transition: box-shadow var(--dur) var(--ease);
}
.task:last-child {
  border-bottom: none;
}
.task.dragover {
  box-shadow: inset 0 2px 0 var(--accent);
}

/* 勾选框：尺寸对齐行高，动画呼吸感（默认样式之外补过渡） */
.task .check {
  margin-top: 3px;
  border-radius: var(--radius-md);
  transition: background-color var(--dur) var(--ease), border-color var(--dur) var(--ease);
}

/* 名称：完成时划线 + 褪灰 */
.body {
  flex: 1;
  min-width: 0;
}
.name {
  position: relative;
  display: inline-block;
  color: var(--n-9);
  font-size: 14px;
  line-height: 1.57;
  word-break: break-word;
  transition: color var(--dur) var(--ease);
}
.name::after {
  content: '';
  position: absolute;
  left: 0;
  top: 55%;
  width: 100%;
  height: 1px;
  background: var(--n-6);
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform var(--dur) var(--ease);
}
.task.done .name {
  color: var(--n-6);
}
.task.done .name::after {
  transform: scaleX(1);
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.badge-postponed {
  border-color: transparent;
  background: var(--accent-soft);
  color: var(--accent);
}
.badge-high {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 40%, transparent);
}

/* 行内编辑 */
.edit-input {
  height: 32px;
  padding: 4px 10px;
  font-size: 14px;
}

/* 悬停操作 */
.ops {
  margin-left: auto;
  display: flex;
  gap: 2px;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}
.task:hover .ops,
.task:focus-within .ops {
  opacity: 1;
}
@media (hover: none) {
  .ops {
    opacity: 1;
  }
}
.task .op {
  color: var(--n-6);
  font-size: 12px;
  height: 26px;
}
.task .op:hover {
  color: var(--n-9);
}
.task .op.del:hover {
  color: var(--error);
  background: var(--n-2);
}

/* 列表增删动效 */
.list-leave-active {
  transition: opacity var(--dur) var(--ease), transform var(--dur) var(--ease);
}
.list-leave-to {
  opacity: 0;
  transform: translateX(12px);
}
.list-enter-active {
  transition: opacity 0.3s var(--ease), transform 0.3s var(--ease);
}
.list-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.list-move {
  transition: transform 0.25s var(--ease);
}

/* 过期任务区 */
.overdue {
  margin-top: 18px;
}
.od-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 2px;
}
.od-head .sec-title {
  margin: 0;
}
.od-hint {
  font-size: 12px;
  color: var(--n-6);
  margin-left: auto;
}
.od-date {
  flex-shrink: 0;
  align-self: center;
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 40%, transparent);
  font-variant-numeric: tabular-nums;
}
.od-more {
  display: flex;
  margin: 10px auto 0;
}

/* 已顺延到明天：今日卡内底部，灰态克制，可一键挪回 */
.pp-zone {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--border-dashed);
}
.pp-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 4px;
}
.pp-title {
  font-size: 12px;
  color: var(--n-6);
}
.pp-hint {
  font-size: 12px;
  color: var(--n-5);
  margin-left: auto;
}
.pp-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.pp-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}
.pp-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--n-5);
  text-decoration: line-through;
  text-decoration-color: var(--n-4);
  word-break: break-word;
  transition: color var(--dur) var(--ease);
}
.pp-item:hover .pp-name {
  color: var(--n-7);
}
.pp-back {
  flex-shrink: 0;
  color: var(--n-6);
  font-size: 12px;
  height: 24px;
}
.pp-back:hover {
  color: var(--accent);
}
</style>
