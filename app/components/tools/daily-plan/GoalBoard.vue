<template>
  <section>
    <Card class="new-row flex flex-row flex-wrap items-center gap-2.5 p-4">
      <Select v-model="newType">
        <SelectTrigger class="type-input">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="week">周目标</SelectItem>
          <SelectItem value="month">月目标</SelectItem>
        </SelectContent>
      </Select>
      <Input
        v-model="newTitle"
        class="title-input"
        placeholder="目标标题，例如：读完《设计中的设计》前三章"
        @keydown.enter="create"
      />
      <Input v-model="newDeadline" type="date" class="date-input" />
      <Button :disabled="!newTitle.trim()" @click="create">新建目标</Button>
    </Card>

    <p v-if="!goals.length" class="empty-card">
      🎯 还没有目标。先立一个小的——一周内能看见进度那种。
    </p>

    <div class="goal-grid">
      <Card v-for="g in goals" :key="g.id" class="goal gap-0 p-4">
        <header class="g-head">
          <Input
            v-if="editingId === g.id"
            v-model="editTitle"
            :ref="focusEl"
            class="title-edit"
            @keydown.enter="saveEdit(g)"
            @keydown.esc="editingId = null"
          />
          <h3 v-else class="g-title" title="双击可改名" @dblclick="startEdit(g)">{{ g.title }}</h3>

          <div class="g-badges">
            <Badge variant="outline">{{ g.type === 'week' ? '周' : '月' }}</Badge>
            <Badge v-if="g.deadline" variant="outline" :class="{ overdue: isOverdue(g) }">
              {{ g.deadline.slice(5) }}{{ isOverdue(g) ? ' · 已过期' : '' }}
            </Badge>
          </div>

          <div class="ops">
            <template v-if="editingId === g.id">
              <Button variant="ghost" size="xs" class="op" @click="saveEdit(g)">保存</Button>
              <Button variant="ghost" size="xs" class="op" @click="editingId = null">取消</Button>
            </template>
            <Button v-else variant="ghost" size="xs" class="op" @click="startEdit(g)">编辑</Button>

            <AlertDialog>
              <AlertDialogTrigger as-child>
                <Button variant="ghost" size="xs" class="op del">删除</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>删除这个目标？</AlertDialogTitle>
                  <AlertDialogDescription>
                    「{{ g.title }}」及其全部子任务会被移除，此操作不可撤销。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>取消</AlertDialogCancel>
                  <AlertDialogAction
                    class="bg-destructive text-white hover:bg-destructive/90"
                    @click="removeGoal(g)"
                  >
                    确认删除
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </header>

        <div class="g-progress">
          <Progress :model-value="subPct(g)" class="h-1.5 flex-1" />
          <span class="g-count">{{ doneOf(g) }}/{{ g.subtasks.length }}</span>
        </div>

        <ul v-if="g.subtasks.length" class="sub-list">
          <li v-for="s in g.subtasks" :key="s.id" class="sub" :class="{ done: s.done }">
            <Checkbox
              :model-value="s.done"
              class="check"
              :aria-label="s.done ? '标记未完成' : '标记完成'"
              @update:model-value="toggleSubtask(s)"
            />
            <span class="s-name">{{ s.name }}</span>
            <div class="s-ops">
              <Button variant="ghost" size="xs" class="op" @click="injectDraft(s.name)">
                加入今日
              </Button>
              <Button
                variant="ghost"
                size="xs"
                class="op del"
                aria-label="删除子任务"
                @click="removeSubtask(g, s)"
              >
                ✕
              </Button>
            </div>
          </li>
        </ul>
        <p v-else class="sub-empty">还没有拆解，先加一个周五前能完成的小块。</p>

        <div class="sub-add">
          <Input v-model="subDrafts[g.id]" placeholder="加一个子任务" @keydown.enter="addSub(g)" />
          <Button variant="ghost" size="sm" @click="addSub(g)">添加</Button>
        </div>
      </Card>
    </div>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { type Goal } from '~/composables/useDailyPlan'
import { useDailyPlan } from '~/composables/useDailyPlan'

const {
  todayDate,
  goals,
  addGoal,
  renameGoal,
  removeGoal,
  addSubtask,
  toggleSubtask,
  removeSubtask,
  injectDraft
} = useDailyPlan()

// --- 新建 ---
const newType = ref<'week' | 'month'>('week')
const newTitle = ref('')
const newDeadline = ref('')

/** 创建目标（当前表单内容 → addGoal）。 */
async function create() {
  if (!newTitle.value.trim()) return
  try {
    await addGoal({
      type: newType.value,
      title: newTitle.value,
      deadline: newDeadline.value || undefined
    })
    newTitle.value = ''
    newDeadline.value = ''
  } catch {
    // 提示已由 api 出口给出
  }
}

// --- 标题行内编辑 ---
const editingId = ref<number | null>(null)
const editTitle = ref('')

/** 动态出现的输入框自动聚焦。 */
const focusEl = (el: unknown) => {
  const e = (el as { $el?: HTMLInputElement })?.$el ?? (el as HTMLInputElement | null)
  e?.focus?.()
}

/** 进入目标标题编辑态。 */
function startEdit(g: Goal) {
  editingId.value = g.id
  editTitle.value = g.title
}
/** 保存目标标题编辑。 */
async function saveEdit(g: Goal) {
  try {
    await renameGoal(g, editTitle.value)
  } finally {
    editingId.value = null
  }
}

// --- 子任务 ---
const subDrafts = reactive<Record<number, string>>({})

/** 给目标追加一条子任务。 */
async function addSub(g: Goal) {
  const name = subDrafts[g.id] ?? ''
  if (!name.trim()) return
  try {
    await addSubtask(g, name)
    subDrafts[g.id] = ''
  } catch {
    // 提示已由 api 出口给出
  }
}

/** 已完成子任务数。 */
function doneOf(g: Goal): number {
  return g.subtasks.filter((s) => s.done).length
}
/** 子任务完成百分比（进度条宽度）。 */
function subPct(g: Goal): number {
  return g.subtasks.length ? Math.round((doneOf(g) / g.subtasks.length) * 100) : 0
}
/** 截止日是否已过且未全部完成。 */
function isOverdue(g: Goal): boolean {
  return !!g.deadline && g.deadline < todayDate.value && doneOf(g) < g.subtasks.length
}
</script>

<style scoped>
/* 新建行：布局走 utility（Card 默认 flex-col，横排必须显式 flex-row） */
.new-row {
  margin-bottom: 18px;
}
.type-input {
  width: 110px;
}
.title-input {
  flex: 1;
  min-width: 220px;
}
.date-input {
  width: 160px;
}

.empty-card {
  text-align: center;
  color: var(--n-6);
  font-size: 13px;
  line-height: 2;
  padding: 44px 0;
  margin: 0;
}

/* 目标卡网格 */
.goal-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 18px;
}

.g-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  flex-wrap: wrap;
}
.g-title {
  margin: 2px 0 0;
  font-size: 15px;
  font-weight: 500;
  line-height: 1.5;
  color: var(--n-10);
  word-break: break-word;
  flex: 1;
  min-width: 0;
}
.title-edit {
  flex: 1;
  min-width: 140px;
  height: 32px;
  padding: 4px 10px;
  font-size: 14px;
}
.g-badges {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}
.badge.overdue {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 40%, transparent);
}

/* 悬停操作 */
.ops {
  display: flex;
  gap: 2px;
  margin-left: auto;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}
.goal:hover .ops,
.goal:focus-within .ops {
  opacity: 1;
}
@media (hover: none) {
  .ops {
    opacity: 1;
  }
}
.goal .op {
  color: var(--n-6);
  font-size: 12px;
  height: 26px;
}
.goal .op:hover {
  color: var(--n-9);
}
.goal .op.del:hover {
  color: var(--error);
  background: var(--n-2);
}

/* 子任务进度 */
.g-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 12px 0 4px;
}
.g-count {
  font-size: 12px;
  color: var(--n-7);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

/* 子任务列表 */
.sub-list {
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
}
.sub {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border);
}
.sub:last-child {
  border-bottom: none;
}
.sub .check {
  margin-top: 2px;
  border-radius: var(--radius-md);
  transition: background-color var(--dur) var(--ease), border-color var(--dur) var(--ease);
}
.s-name {
  flex: 1;
  min-width: 0;
  color: var(--n-9);
  font-size: 13px;
  line-height: 1.54;
  word-break: break-word;
  transition: color var(--dur) var(--ease);
}
.sub.done .s-name {
  color: var(--n-6);
  text-decoration: line-through;
  text-decoration-color: var(--n-5);
}
.s-ops {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}
.sub:hover .s-ops,
.sub:focus-within .s-ops {
  opacity: 1;
}
@media (hover: none) {
  .s-ops {
    opacity: 1;
  }
}
.sub .op {
  color: var(--n-6);
  font-size: 12px;
  height: 24px;
}
.sub .op:hover {
  color: var(--n-9);
}
.sub .op.del:hover {
  color: var(--error);
}

.sub-empty {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--n-6);
}

/* 加子任务 */
.sub-add {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--border-dashed);
}
.sub-add > :first-child {
  flex: 1;
}
</style>
