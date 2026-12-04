/**
 * 每日计划 —— 数据层（better-sqlite3 单例 + 全部 CRUD 与统计）。
 * 库文件 .data/daily-plan.db，四张表建表语句见 initSql。
 * 行属性是 snake_case，对外统一映射为 camelCase 对象。
 */

import { createError } from '#imports'
import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

// --- 1. 连接（模块级单例） ---
const dataDir = path.join(process.cwd(), '.data')
mkdirSync(dataDir, { recursive: true })
const db = new Database(path.join(dataDir, 'daily-plan.db'))
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

db.exec(`
  CREATE TABLE IF NOT EXISTS daily_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    name TEXT NOT NULL,
    time_slot TEXT,
    priority TEXT,
    category TEXT,
    done INTEGER NOT NULL DEFAULT 0,
    postponed INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
  CREATE INDEX IF NOT EXISTS idx_tasks_date ON daily_tasks(date);

  CREATE TABLE IF NOT EXISTS daily_reviews (
    date TEXT PRIMARY KEY,
    q_best TEXT NOT NULL DEFAULT '',
    q_unfinished TEXT NOT NULL DEFAULT '',
    q_improve TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK (type IN ('week', 'month')),
    title TEXT NOT NULL,
    deadline TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS goal_subtasks (
    goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS ideas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    time_minutes INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS habit_logs (
    habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    PRIMARY KEY (habit_id, date)
  );
`)

// 老库迁移：habits 补 time_minutes 列（2026-11 习惯按时间词分区排序）
{
  const cols = db.prepare("PRAGMA table_info('habits')").all() as { name: string }[]
  if (!cols.some((c) => c.name === 'time_minutes')) {
    db.exec('ALTER TABLE habits ADD COLUMN time_minutes INTEGER')
  }
}

// --- 2. 类型与工具 ---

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

export interface TaskInput {
  name: string
  timeSlot?: string
  priority?: string
  category?: string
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

// 日期必须是 YYYY-MM-DD，不合法直接抛 400
export function assertDateStr(d: unknown, label = 'date'): string {
  const s = typeof d === 'string' ? d.trim() : ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw createError({ statusCode: 400, statusMessage: `${label} 格式应为 YYYY-MM-DD` })
  }
  return s
}

// 本地时区今天的 YYYY-MM-DD（toISOString 是 UTC，跨天会错）
function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// 日期字符串加 n 天（走本地时区，避免 UTC 偏移坑）
function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y!, (m ?? 1) - 1, (d ?? 1) + n)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

// --- 3. 任务 CRUD ---

interface TaskRow {
  id: number
  date: string
  name: string
  time_slot: string | null
  priority: string | null
  category: string | null
  done: number
  postponed: number
  sort_order: number
  created_at: string
}

/** 行记录 → Task（snake_case 转 camelCase、0/1 转 boolean）。 */
function toTask(r: TaskRow): Task {
  return {
    id: r.id,
    date: r.date,
    name: r.name,
    timeSlot: r.time_slot,
    priority: r.priority,
    category: r.category,
    done: r.done === 1,
    postponed: r.postponed === 1,
    sortOrder: r.sort_order,
    createdAt: r.created_at
  }
}

/** 列出某日任务（排序位优先，同位按创建序）。 */
export function listTasks(date: string): Task[] {
  const rows = db
    .prepare('SELECT * FROM daily_tasks WHERE date = ? ORDER BY sort_order, id')
    .all(date) as TaskRow[]
  return rows.map(toTask)
}

// 批量建任务，sort_order 接在当日末尾
export function createTasks(date: string, items: TaskInput[]): Task[] {
  const baseRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM daily_tasks WHERE date = ?')
    .get(date) as { m: number } | undefined
  const base = baseRow?.m ?? -1
  const stmt = db.prepare(
    'INSERT INTO daily_tasks (date, name, time_slot, priority, category, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
  )
  db.transaction(() => {
    items.forEach((t, i) => {
      stmt.run(date, t.name, t.timeSlot ?? null, t.priority ?? null, t.category ?? null, base + 1 + i)
    })
  })()
  return listTasks(date)
}

// 白名单更新：字段存在才进 SET 子句
export function updateTask(
  id: number,
  patch: { name?: string; timeSlot?: string | null; priority?: string | null; category?: string | null; done?: boolean; postponed?: boolean; date?: string }
): Task {
  const sets: string[] = []
  const params: unknown[] = []
  if (patch.name !== undefined) {
    if (!patch.name.trim()) throw createError({ statusCode: 400, statusMessage: 'name 不能为空' })
    sets.push('name = ?')
    params.push(patch.name.trim())
  }
  if (patch.timeSlot !== undefined) { sets.push('time_slot = ?'); params.push(patch.timeSlot || null) }
  if (patch.priority !== undefined) { sets.push('priority = ?'); params.push(patch.priority || null) }
  if (patch.category !== undefined) { sets.push('category = ?'); params.push(patch.category || null) }
  if (patch.done !== undefined) { sets.push('done = ?'); params.push(patch.done ? 1 : 0) }
  if (patch.postponed !== undefined) { sets.push('postponed = ?'); params.push(patch.postponed ? 1 : 0) }
  if (patch.date !== undefined) {
    assertDateStr(patch.date)
    sets.push('date = ?')
    params.push(patch.date)
  }
  if (!sets.length) throw createError({ statusCode: 400, statusMessage: '没有可更新的字段' })

  const info = db.prepare(`UPDATE daily_tasks SET ${sets.join(', ')} WHERE id = ?`).run(...params, id)
  if (info.changes === 0) throw createError({ statusCode: 404, statusMessage: '任务不存在' })
  const row = db.prepare('SELECT * FROM daily_tasks WHERE id = ?').get(id) as TaskRow
  return toTask(row)
}

/** 按 id 删除任务（不存在抛 404）。 */
export function deleteTask(id: number): void {
  const info = db.prepare('DELETE FROM daily_tasks WHERE id = ?').run(id)
  if (info.changes === 0) throw createError({ statusCode: 404, statusMessage: '任务不存在' })
}

// 拖拽排序：ids 数组顺序即新 sort_order
export function reorderTasks(date: string, ids: number[]): void {
  assertDateStr(date)
  const stmt = db.prepare('UPDATE daily_tasks SET sort_order = ? WHERE id = ? AND date = ?')
  db.transaction(() => {
    ids.forEach((id, i) => stmt.run(i, id, date))
  })()
}

// 未完成任务整体顺延（缺省次日）或移到指定日，打上顺延标记，返回搬家数量
export function postponeUnfinished(from: string, to?: string): number {
  assertDateStr(from)
  if (to !== undefined) {
    assertDateStr(to, 'to')
    if (to <= from) {
      throw createError({ statusCode: 400, statusMessage: '顺延目标日期必须晚于原日期' })
    }
  }
  const tomorrow = to ?? addDays(from, 1)
  const undone = db
    .prepare('SELECT id FROM daily_tasks WHERE date = ? AND done = 0 ORDER BY sort_order, id')
    .all(from) as { id: number }[]
  if (!undone.length) return 0
  const baseRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM daily_tasks WHERE date = ?')
    .get(tomorrow) as { m: number } | undefined
  const base = baseRow?.m ?? -1
  const stmt = db.prepare('UPDATE daily_tasks SET date = ?, postponed = 1, sort_order = ? WHERE id = ?')
  db.transaction(() => {
    undone.forEach((r, i) => stmt.run(tomorrow, base + 1 + i, r.id))
  })()
  return undone.length
}

// 单条顺延：未完成任务挪到目标日末尾并打「顺延」标记；to 缺省为当前日期次日，必须晚于当前日期
export function postponeTask(id: number, to?: string): Task {
  if (to !== undefined) assertDateStr(to, 'to')
  const row = db.prepare('SELECT * FROM daily_tasks WHERE id = ?').get(id) as TaskRow | undefined
  if (!row) throw createError({ statusCode: 404, statusMessage: '任务不存在' })
  if (row.done === 1) throw createError({ statusCode: 400, statusMessage: '已完成的任务不用顺延' })
  const target = to ?? addDays(row.date, 1)
  if (target <= row.date) {
    throw createError({ statusCode: 400, statusMessage: '顺延目标日期必须晚于任务当前日期' })
  }
  const baseRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM daily_tasks WHERE date = ?')
    .get(target) as { m: number } | undefined
  const base = baseRow?.m ?? -1
  db.prepare('UPDATE daily_tasks SET date = ?, postponed = 1, sort_order = ? WHERE id = ?').run(
    target,
    base + 1,
    id
  )
  return toTask(db.prepare('SELECT * FROM daily_tasks WHERE id = ?').get(id) as TaskRow)
}

// 过期未完成：日期早于今天且未完成的任务，最近的在前
export function listOverdue(): Task[] {
  const rows = db
    .prepare('SELECT * FROM daily_tasks WHERE date < ? AND done = 0 ORDER BY date DESC, sort_order, id')
    .all(localToday()) as TaskRow[]
  return rows.map(toTask)
}

// 今天顺延到明天的任务（挪回候选；该集合只可能来自今天的顺延操作）
export function listPostponed(): Task[] {
  const rows = db
    .prepare('SELECT * FROM daily_tasks WHERE date = ? AND postponed = 1 ORDER BY sort_order, id')
    .all(addDays(localToday(), 1)) as TaskRow[]
  return rows.map(toTask)
}

// 挪回今天：清顺延标记并排到今日末尾
export function restoreTask(id: number): Task {
  const row = db.prepare('SELECT * FROM daily_tasks WHERE id = ?').get(id) as TaskRow | undefined
  if (!row) throw createError({ statusCode: 404, statusMessage: '任务不存在' })
  const today = localToday()
  const baseRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM daily_tasks WHERE date = ?')
    .get(today) as { m: number } | undefined
  const base = baseRow?.m ?? -1
  db.prepare('UPDATE daily_tasks SET date = ?, postponed = 0, sort_order = ? WHERE id = ?').run(
    today,
    base + 1,
    id
  )
  return toTask(db.prepare('SELECT * FROM daily_tasks WHERE id = ?').get(id) as TaskRow)
}

// --- 4. 复盘 ---

interface ReviewRow {
  date: string
  q_best: string
  q_unfinished: string
  q_improve: string
  updated_at: string
}

/** 行记录 → Review。 */
function toReview(r: ReviewRow): Review {
  return { date: r.date, qBest: r.q_best, qUnfinished: r.q_unfinished, qImprove: r.q_improve, updatedAt: r.updated_at }
}

/** 取某日复盘（无记录返回空模板）。 */
export function getReview(date: string): Review {
  const row = db.prepare('SELECT * FROM daily_reviews WHERE date = ?').get(date) as ReviewRow | undefined
  return row
    ? toReview(row)
    : { date, qBest: '', qUnfinished: '', qImprove: '', updatedAt: '' }
}

/** 保存某日复盘三问（存在则覆盖）。 */
export function upsertReview(date: string, q: { qBest: string; qUnfinished: string; qImprove: string }): Review {
  db.prepare(
    `INSERT INTO daily_reviews (date, q_best, q_unfinished, q_improve) VALUES (?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       q_best = excluded.q_best,
       q_unfinished = excluded.q_unfinished,
       q_improve = excluded.q_improve,
       updated_at = datetime('now', 'localtime')`
  ).run(date, q.qBest, q.qUnfinished, q.qImprove)
  return getReview(date)
}

// --- 5. 目标与子任务 ---

interface GoalRow {
  id: number
  type: 'week' | 'month'
  title: string
  deadline: string | null
  created_at: string
}

interface SubRow {
  id: number
  goal_id: number
  name: string
  done: number
}

/** 组装 Goal（目标行 + 已按 goal_id 归组的子任务）。 */
function toGoal(g: GoalRow, subs: SubRow[]): Goal {
  return {
    id: g.id,
    type: g.type,
    title: g.title,
    deadline: g.deadline,
    createdAt: g.created_at,
    subtasks: subs.map((s) => ({ id: s.id, goalId: s.goal_id, name: s.name, done: s.done === 1 }))
  }
}

/** 列出全部目标（新的在前），子任务一次查出后按 goal_id 归组。 */
export function listGoals(): Goal[] {
  const goals = db.prepare('SELECT * FROM goals ORDER BY created_at DESC, id DESC').all() as GoalRow[]
  const subs = db.prepare('SELECT * FROM goal_subtasks ORDER BY id').all() as SubRow[]
  return goals.map((g) => toGoal(g, subs.filter((s) => s.goal_id === g.id)))
}

/** 取单个目标（不存在抛 404）。 */
export function getGoal(id: number): Goal {
  const g = db.prepare('SELECT * FROM goals WHERE id = ?').get(id) as GoalRow | undefined
  if (!g) throw createError({ statusCode: 404, statusMessage: '目标不存在' })
  const subs = db.prepare('SELECT * FROM goal_subtasks WHERE goal_id = ? ORDER BY id').all(id) as SubRow[]
  return toGoal(g, subs)
}

/** 创建目标并写入子任务（单事务），返回完整目标。 */
export function createGoal(input: {
  type: 'week' | 'month'
  title: string
  deadline?: string | null
  subtasks?: string[]
}): Goal {
  assertGoalType(input.type)
  if (!input.title.trim()) throw createError({ statusCode: 400, statusMessage: 'title 不能为空' })
  let deadline: string | null = null
  if (input.deadline) {
    deadline = assertDateStr(input.deadline, 'deadline')
  }
  const insert = db.prepare('INSERT INTO goals (type, title, deadline) VALUES (?, ?, ?)')
  const insertSub = db.prepare('INSERT INTO goal_subtasks (goal_id, name) VALUES (?, ?)')
  const id = db.transaction(() => {
    const info = insert.run(input.type, input.title.trim(), deadline)
    const goalId = Number(info.lastInsertRowid)
    for (const name of input.subtasks ?? []) {
      const n = name.trim()
      if (n) insertSub.run(goalId, n)
    }
    return goalId
  })()
  return getGoal(id)
}

/** 校验目标类型只能是 week/month，否则抛 400。 */
export function assertGoalType(t: unknown): asserts t is 'week' | 'month' {
  if (t !== 'week' && t !== 'month') {
    throw createError({ statusCode: 400, statusMessage: 'type 只能是 week 或 month' })
  }
}

/** 白名单更新目标标题/截止日（未传字段不动）。 */
export function updateGoal(id: number, patch: { title?: string; deadline?: string | null }): Goal {
  const sets: string[] = []
  const params: unknown[] = []
  if (patch.title !== undefined) {
    if (!patch.title.trim()) throw createError({ statusCode: 400, statusMessage: 'title 不能为空' })
    sets.push('title = ?')
    params.push(patch.title.trim())
  }
  if (patch.deadline !== undefined) {
    sets.push('deadline = ?')
    params.push(patch.deadline ? assertDateStr(patch.deadline, 'deadline') : null)
  }
  if (!sets.length) throw createError({ statusCode: 400, statusMessage: '没有可更新的字段' })
  const info = db.prepare(`UPDATE goals SET ${sets.join(', ')} WHERE id = ?`).run(...params, id)
  if (info.changes === 0) throw createError({ statusCode: 404, statusMessage: '目标不存在' })
  return getGoal(id)
}

export function deleteGoal(id: number): void {
  const info = db.prepare('DELETE FROM goals WHERE id = ?').run(id)
  if (info.changes === 0) throw createError({ statusCode: 404, statusMessage: '目标不存在' })
  // 子任务由外键 ON DELETE CASCADE 自动清理
}

/** 给目标追加子任务。 */
export function addSubtask(goalId: number, name: string): Subtask {
  if (!name.trim()) throw createError({ statusCode: 400, statusMessage: 'name 不能为空' })
  const goal = db.prepare('SELECT id FROM goals WHERE id = ?').get(goalId)
  if (!goal) throw createError({ statusCode: 404, statusMessage: '目标不存在' })
  const info = db
    .prepare('INSERT INTO goal_subtasks (goal_id, name) VALUES (?, ?)')
    .run(goalId, name.trim())
  return getSubtask(Number(info.lastInsertRowid))
}

/** 按 id 取子任务（不存在抛 404）。 */
function getSubtask(id: number): Subtask {
  const s = db.prepare('SELECT * FROM goal_subtasks WHERE id = ?').get(id) as SubRow | undefined
  if (!s) throw createError({ statusCode: 404, statusMessage: '子任务不存在' })
  return { id: s.id, goalId: s.goal_id, name: s.name, done: s.done === 1 }
}

/** 白名单更新子任务名称/完成状态。 */
export function updateSubtask(id: number, patch: { name?: string; done?: boolean }): Subtask {
  const sets: string[] = []
  const params: unknown[] = []
  if (patch.name !== undefined) {
    if (!patch.name.trim()) throw createError({ statusCode: 400, statusMessage: 'name 不能为空' })
    sets.push('name = ?')
    params.push(patch.name.trim())
  }
  if (patch.done !== undefined) { sets.push('done = ?'); params.push(patch.done ? 1 : 0) }
  if (!sets.length) throw createError({ statusCode: 400, statusMessage: '没有可更新的字段' })
  const info = db.prepare(`UPDATE goal_subtasks SET ${sets.join(', ')} WHERE id = ?`).run(...params, id)
  if (info.changes === 0) throw createError({ statusCode: 404, statusMessage: '子任务不存在' })
  return getSubtask(id)
}

/** 按 id 删除子任务。 */
export function deleteSubtask(id: number): void {
  const info = db.prepare('DELETE FROM goal_subtasks WHERE id = ?').run(id)
  if (info.changes === 0) throw createError({ statusCode: 404, statusMessage: '子任务不存在' })
}

// --- 6. 统计 ---

export function getStats(): Stats {
  const today = localToday()

  // 近 7 日（含今天）逐日总数/完成数
  const rangeStmt = db.prepare(
    'SELECT date, COUNT(*) AS total, SUM(done) AS done FROM daily_tasks WHERE date BETWEEN ? AND ? GROUP BY date'
  )
  const rangeStart = addDays(today, -6)
  const byDate = new Map<string, DayStat>()
  for (const r of rangeStmt.all(rangeStart, today) as { date: string; total: number; done: number }[]) {
    byDate.set(r.date, { date: r.date, total: r.total, done: r.done })
  }
  const last7: DayStat[] = []
  for (let i = 6; i >= 0; i--) {
    const d = addDays(today, -i)
    const s = byDate.get(d)
    last7.push(s ?? { date: d, total: 0, done: 0 })
  }

  // 本周完成率（周一 ~ 周日）
  const dayIdx = (new Date().getDay() + 6) % 7 // 周一=0
  const weekStart = addDays(today, -dayIdx)
  const weekEnd = addDays(weekStart, 6)
  const weekRow = db
    .prepare('SELECT COUNT(*) AS total, SUM(done) AS done FROM daily_tasks WHERE date BETWEEN ? AND ?')
    .get(weekStart, weekEnd) as { total: number; done: number | null } | undefined
  const weekRate =
    weekRow && weekRow.total > 0 ? Math.round(((weekRow.done ?? 0) / weekRow.total) * 100) : null

  // 连续打卡：当日完成 ≥1 算打卡；今天还没完成不打断，从昨天倒推
  const doneDates = new Set(
    (
      db
        .prepare('SELECT date FROM daily_tasks WHERE done = 1 GROUP BY date')
        .all() as { date: string }[]
    ).map((r) => r.date)
  )
  let streak = 0
  let cursor = doneDates.has(today) ? today : addDays(today, -1)
  while (doneDates.has(cursor)) {
    streak++
    cursor = addDays(cursor, -1)
  }

  return { weekRate, streak, last7 }
}

// --- 11. 灵感速记 ---

export interface Idea {
  id: number
  content: string
  status: 'open' | 'done'
  createdAt: string
}

interface IdeaRow {
  id: number
  content: string
  status: string
  created_at: string
}

/** 行记录 → Idea（status 收敛为两个合法值）。 */
function toIdea(r: IdeaRow): Idea {
  return {
    id: r.id,
    content: r.content,
    status: r.status === 'done' ? 'done' : 'open',
    createdAt: r.created_at
  }
}

/** 全部灵感：待处理在前（新→旧），已处理在后（前端折叠展示）。 */
export function listIdeas(): Idea[] {
  const rows = db
    .prepare("SELECT * FROM ideas ORDER BY status = 'open' DESC, id DESC")
    .all() as IdeaRow[]
  return rows.map(toIdea)
}

/** 新增一条灵感。 */
export function createIdea(content: string): Idea {
  const info = db.prepare('INSERT INTO ideas (content) VALUES (?)').run(content)
  return toIdea(db.prepare('SELECT * FROM ideas WHERE id = ?').get(info.lastInsertRowid) as IdeaRow)
}

/** 灵感状态流转（open ↔ done）。 */
export function updateIdeaStatus(id: number, status: 'open' | 'done'): Idea {
  const info = db.prepare('UPDATE ideas SET status = ? WHERE id = ?').run(status, id)
  if (info.changes === 0) {
    throw createError({ statusCode: 404, statusMessage: '灵感不存在' })
  }
  return toIdea(db.prepare('SELECT * FROM ideas WHERE id = ?').get(id) as IdeaRow)
}

/** 删除灵感。 */
export function deleteIdea(id: number): void {
  db.prepare('DELETE FROM ideas WHERE id = ?').run(id)
}

// --- 12. 习惯打卡 ---

export interface Habit {
  id: number
  name: string
  timeMinutes: number | null
  createdAt: string
  todayDone: boolean
  streak: number
  total: number
}

interface HabitRow {
  id: number
  name: string
  time_minutes: number | null
  created_at: string
}

/**
 * 从习惯名解析语义时间（一天内分钟数，0 = 00:00；null = 无时间语义）。
 * 钟点优先（7:30 / 23点 / 10时 / 八点半 / 十二点，支持中文数字），
 * 其次时段词（晨→07:00 档、睡前→23:00 档等）；识别不了返回 null。
 */
const PERIOD_WORDS: Array<[string, number]> = [
  ['凌晨', 120],
  ['早晨', 420],
  ['早上', 420],
  ['早饭', 420],
  ['早餐', 420],
  ['晨', 420],
  ['上午', 540],
  ['正午', 720],
  ['中午', 720],
  ['午饭', 720],
  ['午餐', 720],
  ['午后', 780],
  ['下午', 780],
  ['傍晚', 1020],
  ['晚上', 1140],
  ['晚间', 1140],
  ['每晚', 1140],
  ['晚饭', 1140],
  ['夜里', 1260],
  ['夜间', 1260],
  ['深夜', 1260],
  ['睡前', 1380],
  ['临睡', 1380],
  ['就寝', 1380],
  ['睡觉', 1380]
]

/** 中文数字小时解析（一~二十三：八/十二/二十三点），失败返回 null。 */
function parseChineseHour(s: string): number | null {
  const digits: Record<string, number> = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
  if (digits[s] !== undefined) return digits[s]!
  const m = /^(十)([零一二两三四五六七八九])?$|^([零一二两三四五六七八九])?十([零一二两三四五六七八九])?$/.exec(s)
  if (!m) return null
  if (m[1]) return 10 + (m[2] ? digits[m[2]]! : 0) // 十 / 十二
  const tens = m[3] ? digits[m[3]!]! : 1
  return tens * 10 + (m[4] ? digits[m[4]!]! : 0) // 二十 / 二十三
}

/** 中文数字分钟解析（半=30 / 一刻=15 / 数字 0-59），失败返回 null。 */
function parseChineseMinute(s: string): number | null {
  if (s === '半') return 30
  if (s === '一刻') return 15
  const h = parseChineseHour(s)
  if (h !== null && h >= 0 && h <= 59) return h
  const m = /^([零一二两三四五])?十([零一二三四五六七八九])?$/.exec(s)
  if (m) {
    const tens = m[1] ? { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5 }[m[1]]! : 1
    return tens * 10 + (m[2] ? parseChineseHour(m[2])! : 0)
  }
  return null
}

export function parseTimeMinutes(name: string): number | null {
  const clock = /(\d{1,2}|[零一二两三四五六七八九十]{1,3})\s*[:：点时]\s*(半|一刻|\d{1,2}|[零一二两三四五六七八九十]{1,3})?/.exec(name)
  if (clock) {
    let h = /^\d+$/.test(clock[1]) ? Number(clock[1]) : parseChineseHour(clock[1])
    const mStr = clock[2]
    const m = mStr === undefined ? 0 : /^\d+$/.test(mStr) ? Number(mStr) : mStr === '半' ? 30 : mStr === '一刻' ? 15 : parseChineseMinute(mStr)
    if (h !== null && m !== null && m <= 59) {
      // 钟点前的下午/晚上语境：12 小时制转 24 小时制（12 点归 0 点）
      const prefix = name.slice(0, clock.index)
      if (h <= 12 && /下午|午后|傍晚|晚上|晚间|每晚|夜里|夜间|深夜/.test(prefix)) {
        h = h === 12 ? 0 : h + 12
      }
      if (h <= 23) return h * 60 + m
    }
  }
  for (const [word, minutes] of PERIOD_WORDS) {
    if (name.includes(word)) return minutes
  }
  return null
}

// 启动回填：老数据/解析逻辑升级后，存量习惯自动重新解析时间词（幂等，无时间的仍是 NULL）
{
  const rows = db
    .prepare('SELECT id, name FROM habits WHERE time_minutes IS NULL')
    .all() as { id: number; name: string }[]
  const upd = db.prepare('UPDATE habits SET time_minutes = ? WHERE id = ?')
  for (const r of rows) upd.run(parseTimeMinutes(r.name), r.id)
}

/**
 * 计算单习惯的 连续天数/累计天数/今日是否已打。
 * 连续规则与任务 streak 一致：今天没打不打断（从昨天倒推），给当天留机会。
 */
function habitMetrics(dates: Set<string>, today: string): { todayDone: boolean; streak: number; total: number } {
  let streak = 0
  let cursor = dates.has(today) ? today : addDays(today, -1)
  while (dates.has(cursor)) {
    streak++
    cursor = addDays(cursor, -1)
  }
  return { todayDone: dates.has(today), streak, total: dates.size }
}

/** 全部习惯（含今日打卡状态、连续天数、累计天数），按创建序。 */
export function listHabits(): Habit[] {
  const today = localToday()
  // 有时间语义的按时刻从早到晚在前，无时间的按添加序在后
  const habits = db
    .prepare('SELECT * FROM habits ORDER BY (time_minutes IS NULL), time_minutes, id')
    .all() as HabitRow[]
  const logs = db.prepare('SELECT habit_id, date FROM habit_logs').all() as {
    habit_id: number
    date: string
  }[]
  const byHabit = new Map<number, Set<string>>()
  for (const l of logs) {
    let set = byHabit.get(l.habit_id)
    if (!set) {
      set = new Set<string>()
      byHabit.set(l.habit_id, set)
    }
    set.add(l.date)
  }
  return habits.map((h) => ({
    id: h.id,
    name: h.name,
    timeMinutes: h.time_minutes,
    createdAt: h.created_at,
    ...habitMetrics(byHabit.get(h.id) ?? new Set<string>(), today)
  }))
}

/** 取单个习惯的当前状态（内部复用）。 */
function getHabit(id: number, today: string): Habit {
  const row = db.prepare('SELECT * FROM habits WHERE id = ?').get(id) as HabitRow | undefined
  if (!row) {
    throw createError({ statusCode: 404, statusMessage: '习惯不存在' })
  }
  const logs = db.prepare('SELECT date FROM habit_logs WHERE habit_id = ?').all(id) as {
    date: string
  }[]
  return {
    id: row.id,
    name: row.name,
    timeMinutes: row.time_minutes,
    createdAt: row.created_at,
    ...habitMetrics(new Set(logs.map((l) => l.date)), today)
  }
}

/** 新增习惯（名称里的时间词自动解析为排序时刻）。 */
export function createHabit(name: string): Habit {
  const info = db
    .prepare('INSERT INTO habits (name, time_minutes) VALUES (?, ?)')
    .run(name, parseTimeMinutes(name))
  return getHabit(Number(info.lastInsertRowid), localToday())
}

/** 习惯改名（时间词随新名称重新解析，自动换分区换位置）。 */
export function updateHabitName(id: number, name: string): Habit {
  const info = db
    .prepare('UPDATE habits SET name = ?, time_minutes = ? WHERE id = ?')
    .run(name, parseTimeMinutes(name), id)
  if (info.changes === 0) {
    throw createError({ statusCode: 404, statusMessage: '习惯不存在' })
  }
  return getHabit(id, localToday())
}

/** 删除习惯（打卡记录级联删除）。 */
export function deleteHabit(id: number): void {
  db.prepare('DELETE FROM habits WHERE id = ?').run(id)
}

/** 今日打卡 / 取消打卡切换（当天可反悔），返回切换后的最新状态。 */
export function toggleHabitToday(id: number): Habit {
  return toggleHabitOn(id, localToday())
}

/** 任意历史日期打卡 / 取消切换（补卡与撤销误打），返回切换后的最新状态。 */
export function toggleHabitOn(id: number, date: string): Habit {
  const today = localToday()
  if (date > today) {
    throw createError({ statusCode: 400, statusMessage: '不能给未来的日子打卡' })
  }
  const habit = db.prepare('SELECT created_at FROM habits WHERE id = ?').get(id) as
    | { created_at: string }
    | undefined
  if (!habit) {
    throw createError({ statusCode: 404, statusMessage: '习惯不存在' })
  }
  if (date.slice(0, 10) < habit.created_at.slice(0, 10)) {
    throw createError({ statusCode: 400, statusMessage: '不能早于习惯创建那天' })
  }
  const existing = db
    .prepare('SELECT 1 AS x FROM habit_logs WHERE habit_id = ? AND date = ?')
    .get(id, date)
  if (existing) {
    db.prepare('DELETE FROM habit_logs WHERE habit_id = ? AND date = ?').run(id, date)
  } else {
    db.prepare('INSERT INTO habit_logs (habit_id, date) VALUES (?, ?)').run(id, date)
  }
  return getHabit(id, today)
}

/** 某习惯的全部打卡日期（升序），供月历渲染。 */
export function getHabitLogDates(id: number): string[] {
  const habit = db.prepare('SELECT 1 AS x FROM habits WHERE id = ?').get(id)
  if (!habit) {
    throw createError({ statusCode: 404, statusMessage: '习惯不存在' })
  }
  const rows = db
    .prepare('SELECT date FROM habit_logs WHERE habit_id = ? ORDER BY date')
    .all(id) as { date: string }[]
  return rows.map((r) => r.date)
}
