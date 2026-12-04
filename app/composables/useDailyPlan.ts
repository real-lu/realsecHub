/**
 * 每日计划 —— 全部状态与请求逻辑（组件只管渲染和交互）。
 * 状态放在模块级：四个组件 + 页面壳共享同一份数据。
 * 类型与服务端 db.ts 保持同构（值不跨端导入，避免把 sqlite 打进前端包）。
 */
import { onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

// --- 1. 类型（与服务端 db.ts 同构） ---

export interface Task {
  id: number
  date: string
  name: string
  timeSlot: string | null
  priority: string | null
  category: string | null
  done: boolean
  postponed: boolean
  sortOrder: number
  createdAt: string
}

export interface Review {
  date: string
  qBest: string
  qUnfinished: string
  qImprove: string
  updatedAt: string
}

export interface Subtask {
  id: number
  goalId: number
  name: string
  done: boolean
}

export interface Goal {
  id: number
  type: 'week' | 'month'
  title: string
  deadline: string | null
  createdAt: string
  subtasks: Subtask[]
}

export interface DayStat {
  date: string
  total: number
  done: number
}

export interface Stats {
  weekRate: number | null
  streak: number
  last7: DayStat[]
}

export type TabKey = 'today' | 'ideas' | 'habits' | 'track' | 'review' | 'goals'

// --- 2. 共享状态 ---

const tab = ref<TabKey>('today')
/** 页签定义（key + 标题），页面渲染与 query 校验共用一份。 */
const tabs: { key: TabKey; label: string }[] = [
  { key: 'today', label: '今日计划' },
  { key: 'ideas', label: '灵感箱' },
  { key: 'habits', label: '习惯打卡' },
  { key: 'track', label: '追踪统计' },
  { key: 'review', label: '每日复盘' },
  { key: 'goals', label: '周 / 月目标' }
]
// 跨天感知：响应式"今天"，每分钟/页面重新可见时校准，过午夜自动翻转
const todayDate = ref(localDateStr())

const rawText = ref('')
const tasks = ref<Task[]>([])
const parsing = ref(false)
const enhancing = ref(false)

const trackDate = ref(localDateStr())
const trackTasks = ref<Task[]>([])
const trackLoading = ref(false)

// 过期未完成（早于今天的所有未完成任务），今日页底部展示
const overdueTasks = ref<Task[]>([])
const overdueExpanded = ref(false)

// 今天顺延到明天的任务，今日页底部展示、可挪回
const postponedList = ref<Task[]>([])

const review = ref<Review>({ date: todayDate.value, qBest: '', qUnfinished: '', qImprove: '', updatedAt: '' })
const savingReview = ref(false)
const reviewDate = ref(todayDate.value)
const reviewTasks = ref<Task[]>([])

const goals = ref<Goal[]>([])
const stats = ref<Stats | null>(null)

let loaded = false

// --- 3. 工具 ---

// 本地时区今天（toISOString 是 UTC，晚上会差一天）
function localDateStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// 操作反馈：toast 顶部居中弹出（成功/中性走默认样式，错误走红色）
function setNotice(msg: string, type?: 'error') {
  if (type === 'error') toast.error(msg)
  else toast(msg)
}

// 统一请求出口：失败给温和提示后继续抛出，调用方用 finally 收尾
async function api<T>(url: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  try {
    return await $fetch<T>(url, { method, body })
  } catch (e) {
    const err = e as { data?: { statusMessage?: string } }
    setNotice(err?.data?.statusMessage || '这次操作没成功，稍后再试一次', 'error')
    throw e
  }
}

// --- 4. 任务（今日 + 追踪共用动作） ---

/** 拉取今日任务列表。 */
async function loadTasks() {
  const r = await api<{ tasks: Task[] }>(`/api/tools/daily-plan/tasks?date=${todayDate.value}`, 'GET')
  tasks.value = r.tasks
}

/** 拉取追踪页所选日期的任务。 */
async function loadTrackTasks() {
  trackLoading.value = true
  try {
    const r = await api<{ tasks: Task[] }>(`/api/tools/daily-plan/tasks?date=${trackDate.value}`, 'GET')
    trackTasks.value = r.tasks
  } finally {
    trackLoading.value = false
  }
}

/** 粘贴文本 → 本地按行拆分 → 批量建为今日任务（不调模型，秒回）。 */
async function generatePlan() {
  const text = rawText.value.trim()
  if (!text || parsing.value) return
  parsing.value = true
  try {
    const res = await api<{ tasks: { name: string }[] }>('/api/tools/daily-plan/parse', 'POST', {
      rawText: text
    })
    if (!res.tasks.length) {
      setNotice('没认出待办内容，一行写一件再试试')
      return
    }
    const r = await api<{ tasks: Task[] }>('/api/tools/daily-plan/tasks', 'POST', {
      date: todayDate.value,
      tasks: res.tasks
    })
    tasks.value = r.tasks
    rawText.value = ''
    refreshStats()
  } catch {
    // 提示已由 api 出口给出
  } finally {
    parsing.value = false
  }
}

/** AI 整理：为当前今日任务补时间段/轻重/分类（显式点击的可选动作）。 */
async function enhancePlan() {
  if (!tasks.value.length || enhancing.value) return
  enhancing.value = true
  try {
    const r = await api<{ tasks: Task[] }>('/api/tools/daily-plan/enhance', 'POST', {
      date: todayDate.value
    })
    tasks.value = r.tasks
  } catch {
    // 提示已由 api 出口给出
  } finally {
    enhancing.value = false
  }
}

/** 手动追加一条今日任务。 */
async function addManualTask(name: string) {
  const n = name.trim()
  if (!n) return
  const r = await api<{ tasks: Task[] }>('/api/tools/daily-plan/tasks', 'POST', {
    date: todayDate.value,
    tasks: [{ name: n }]
  })
  tasks.value = r.tasks
}

// 勾选：本地先翻，失败回滚（操作即时反馈）
async function toggleTask(t: Task, list: 'today' | 'track' = 'today') {
  const target = list === 'today' ? tasks : trackTasks
  const row = target.value.find((x) => x.id === t.id)
  if (!row) return
  row.done = !row.done
  try {
    await api(`/api/tools/daily-plan/tasks/${t.id}`, 'PATCH', { done: row.done })
    refreshStats()
  } catch {
    row.done = !row.done
  }
}

/** 重命名任务并同步时间段。 */
async function renameTask(t: Task, name: string) {
  const n = name.trim()
  if (!n || n === t.name) return
  const r = await api<{ task: Task }>(`/api/tools/daily-plan/tasks/${t.id}`, 'PATCH', { name: n })
  const row = tasks.value.find((x) => x.id === t.id)
  if (row) {
    row.name = r.task.name
    row.timeSlot = r.task.timeSlot
  }
}

/** 删除任务（乐观移除，失败重拉）。 */
async function removeTask(t: Task) {
  tasks.value = tasks.value.filter((x) => x.id !== t.id)
  try {
    await api(`/api/tools/daily-plan/tasks/${t.id}`, 'DELETE')
    refreshStats()
  } catch {
    loadTasks()
  }
}

// 拖拽落定：组件算好新顺序，这里乐观重排 + 静默持久化
async function saveOrder(ids: number[]) {
  const map = new Map(tasks.value.map((t) => [t.id, t]))
  tasks.value = ids.map((id) => map.get(id)).filter((t): t is Task => !!t)
  try {
    const r = await api<{ tasks: Task[] }>('/api/tools/daily-plan/tasks/reorder', 'POST', {
      date: todayDate.value,
      ids
    })
    tasks.value = r.tasks
  } catch {
    loadTasks()
  }
}

// 单条顺延：从所有来源列表移除；挪到今天则重拉今日列表（排在末尾）
async function postponeTask(t: Task, to?: string) {
  const r = await api<{ task: Task }>(`/api/tools/daily-plan/tasks/${t.id}/postpone`, 'POST', to ? { to } : {})
  tasks.value = tasks.value.filter((x) => x.id !== t.id)
  trackTasks.value = trackTasks.value.filter((x) => x.id !== t.id)
  overdueTasks.value = overdueTasks.value.filter((x) => x.id !== t.id)
  if (r.task.date === todayDate.value) {
    setNotice('已移到今天')
    await loadTasks()
  } else {
    setNotice('已顺延到明天，今日列表底部可挪回')
    loadPostponed()
  }
  refreshStats()
}

// --- 4b. 过期任务（今日页底部） ---

/** 拉取过期未完成列表。 */
async function loadOverdue() {
  const r = await api<{ tasks: Task[] }>('/api/tools/daily-plan/tasks/overdue', 'GET')
  overdueTasks.value = r.tasks
}

// 原地补勾完成：日期不动，计入当日统计与连续打卡
async function completeOverdue(t: Task) {
  await api(`/api/tools/daily-plan/tasks/${t.id}`, 'PATCH', { done: true })
  overdueTasks.value = overdueTasks.value.filter((x) => x.id !== t.id)
  refreshStats()
}

/** 从过期区删除（乐观移除，失败重拉）。 */
async function removeOverdue(t: Task) {
  overdueTasks.value = overdueTasks.value.filter((x) => x.id !== t.id)
  try {
    await api(`/api/tools/daily-plan/tasks/${t.id}`, 'DELETE')
    refreshStats()
  } catch {
    loadOverdue()
  }
}

// 挪回今天：从已顺延区返回今日列表末尾
async function restore(t: Task) {
  await api(`/api/tools/daily-plan/tasks/${t.id}/restore`, 'POST')
  postponedList.value = postponedList.value.filter((x) => x.id !== t.id)
  await loadTasks()
  refreshStats()
}

/** 拉取「今天顺延到明天」的挪回候选。 */
async function loadPostponed() {
  const r = await api<{ tasks: Task[] }>('/api/tools/daily-plan/tasks/postponed', 'GET')
  postponedList.value = r.tasks
}

// 批量：某日未完成整体顺延（缺省次日）或移到指定日；复盘页按回看日期调用
async function postponeAll(date: string, to?: string) {
  const r = await api<{ moved: number }>('/api/tools/daily-plan/tasks/postpone', 'POST', {
    from: date,
    ...(to ? { to } : {})
  })
  if (r.moved > 0) {
    setNotice(
      to ? `已把 ${r.moved} 项移到今天` : `已把 ${r.moved} 项顺延到明天，今日列表底部可挪回`
    )
  } else {
    setNotice('没有待处理的任务')
  }
  await Promise.all([loadTasks(), loadOverdue(), loadReviewTasks(), loadPostponed()])
  refreshStats()
}

// --- 5. 复盘（支持按日期回看） ---

/** 拉取复盘页所选日期的三问内容。 */
async function loadReview() {
  const r = await api<{ review: Review }>(`/api/tools/daily-plan/review?date=${reviewDate.value}`, 'GET')
  review.value = r.review
}

// 历史日期的当日任务（回看未完成清单用；今天直接用实时 tasks）
async function loadReviewTasks() {
  try {
    const r = await api<{ tasks: Task[] }>(`/api/tools/daily-plan/tasks?date=${reviewDate.value}`, 'GET')
    reviewTasks.value = r.tasks
  } catch {
    // 拉取失败不打断三问展示
  }
}

/** 复盘页数据一次拉齐：三问 + 当日任务。 */
async function loadReviewPage() {
  await Promise.all([loadReview(), loadReviewTasks()])
}

/** 保存复盘三问。 */
async function saveReview() {
  savingReview.value = true
  try {
    const r = await api<{ review: Review }>('/api/tools/daily-plan/review', 'PUT', {
      date: review.value.date,
      qBest: review.value.qBest,
      qUnfinished: review.value.qUnfinished,
      qImprove: review.value.qImprove
    })
    review.value = r.review
    setNotice('复盘已保存')
  } finally {
    savingReview.value = false
  }
}

// --- 6. 统计 ---

/** 静默刷新统计（失败不打扰主流程）。 */
async function refreshStats() {
  try {
    stats.value = await api<Stats>('/api/tools/daily-plan/stats', 'GET')
  } catch {
    // 统计失败不打扰主流程
  }
}

// --- 7. 目标与子任务 ---

/** 拉取全部目标与子任务。 */
async function loadGoals() {
  const r = await api<{ goals: Goal[] }>('/api/tools/daily-plan/goals', 'GET')
  goals.value = r.goals
}

/** 新建目标并插到列表顶部。 */
async function addGoal(input: { type: 'week' | 'month'; title: string; deadline?: string }) {
  const r = await api<{ goal: Goal }>('/api/tools/daily-plan/goals', 'POST', input)
  goals.value.unshift(r.goal)
}

/** 目标改名（同步截止日）。 */
async function renameGoal(g: Goal, title: string) {
  const n = title.trim()
  if (!n || n === g.title) return
  const r = await api<{ goal: Goal }>(`/api/tools/daily-plan/goals/${g.id}`, 'PATCH', { title: n })
  g.title = r.goal.title
  g.deadline = r.goal.deadline
}

/** 删除目标（乐观移除，失败重拉）。 */
async function removeGoal(g: Goal) {
  goals.value = goals.value.filter((x) => x.id !== g.id)
  try {
    await api(`/api/tools/daily-plan/goals/${g.id}`, 'DELETE')
  } catch {
    loadGoals()
  }
}

/** 给目标追加子任务。 */
async function addSubtask(g: Goal, name: string) {
  const n = name.trim()
  if (!n) return
  const r = await api<{ subtask: Subtask }>('/api/tools/daily-plan/subtasks', 'POST', {
    goalId: g.id,
    name: n
  })
  g.subtasks.push(r.subtask)
}

/** 勾选/取消子任务（乐观翻转，失败回滚）。 */
async function toggleSubtask(s: Subtask) {
  s.done = !s.done
  try {
    await api(`/api/tools/daily-plan/subtasks/${s.id}`, 'PATCH', { done: s.done })
  } catch {
    s.done = !s.done
  }
}

/** 删除子任务（乐观移除，失败重拉目标）。 */
async function removeSubtask(g: Goal, s: Subtask) {
  g.subtasks = g.subtasks.filter((x) => x.id !== s.id)
  try {
    await api(`/api/tools/daily-plan/subtasks/${s.id}`, 'DELETE')
  } catch {
    loadGoals()
  }
}

// --- 8. 跨页签注入：子任务 → 今日输入框 ---

/** 把文本注入今日输入框并切到今日页签（目标页「转待办」用）。 */
function injectDraft(text: string) {
  tab.value = 'today'
  rawText.value = rawText.value.trim() ? `${rawText.value.trim()}\n${text}` : text
  setNotice('已加入今日待办输入框，可继续补充或直接生成')
}

// --- 9. 对外 ---

export function useDailyPlan() {
  onMounted(() => {
    if (loaded) return
    loaded = true
    loadTasks()
    loadReview()
    loadGoals()
    loadOverdue()
    loadPostponed()
    refreshStats()

    // 跨天校准：每分钟 + 页面重新可见时检查，过午夜翻转"今天"并刷新数据
    const checkDay = () => {
      const t = localDateStr()
      if (t !== todayDate.value) todayDate.value = t
    }
    setInterval(checkDay, 60_000)
    document.addEventListener('visibilitychange', checkDay)
    watch(todayDate, () => {
      loadTasks()
      loadOverdue()
      loadPostponed()
      refreshStats()
    })
  })

  return {
    // 状态
    tab,
    tabs,
    todayDate,
    rawText,
    tasks,
    parsing,
    enhancing,
    trackDate,
    trackTasks,
    trackLoading,
    overdueTasks,
    overdueExpanded,
    postponedList,
    review,
    savingReview,
    reviewDate,
    reviewTasks,
    loadReviewPage,
    goals,
    stats,
    // 动作
    setNotice,
    generatePlan,
    enhancePlan,
    addManualTask,
    toggleTask,
    renameTask,
    removeTask,
    saveOrder,
    postponeTask,
    restore,
    loadOverdue,
    completeOverdue,
    removeOverdue,
    postponeAll,
    loadTrackTasks,
    saveReview,
    addGoal,
    renameGoal,
    removeGoal,
    addSubtask,
    toggleSubtask,
    removeSubtask,
    injectDraft,
    refreshStats
  }
}
