/**
 * 提示词库 —— 数据层（better-sqlite3 单例 + CRUD）。
 * 库文件 .data/prompts.db，单表 prompts，建表语句见 initSql。
 * 原文可回溯：original_content 非空 = content 为 AI 整理版（恢复见 restorePrompt）。
 */

import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

// --- 1. 连接（模块级单例） ---
const dataDir = path.join(process.cwd(), '.data')
mkdirSync(dataDir, { recursive: true })
const db = new Database(path.join(dataDir, 'prompts.db'))
db.pragma('journal_mode = WAL')

db.exec(`
  CREATE TABLE IF NOT EXISTS prompts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    original_content TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
  CREATE TABLE IF NOT EXISTS prompt_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`)

// 幂等迁移：提示词集归属列（2026-11 提示词集功能）
try {
  db.exec('ALTER TABLE prompts ADD COLUMN group_id INTEGER')
} catch {}
try {
  db.exec('ALTER TABLE prompts ADD COLUMN stage_order INTEGER NOT NULL DEFAULT 0')
} catch {}
// 幂等迁移：卡片类型列（2026-12 知识卡片：提示词 / 方法 / 灵感）
try {
  db.exec("ALTER TABLE prompts ADD COLUMN kind TEXT NOT NULL DEFAULT 'prompt'")
} catch {}

// --- 2. 类型 ---

/** 卡片类型：提示词（可执行模板）/ 方法（经验、流程、步骤）/ 灵感（零散点子）。 */
export type PromptKind = 'prompt' | 'method' | 'idea'

/** 全部合法类型（接口层校验用）。 */
export const PROMPT_KINDS: PromptKind[] = ['prompt', 'method', 'idea']

/** 判断任意值是否为合法卡片类型。 */
export function isPromptKind(v: unknown): v is PromptKind {
  return typeof v === 'string' && (PROMPT_KINDS as string[]).includes(v)
}

export interface Prompt {
  id: number
  title: string
  /** 当前生效正文（可能是 AI 整理版） */
  content: string
  /** 最初粘贴原文；空串 = 从未整理过 */
  originalContent: string
  description: string
  tags: string[]
  pinned: boolean
  /** 卡片类型（旧数据一律为提示词） */
  kind: PromptKind
  /** 归属集 id；null = 散提示词 */
  groupId: number | null
  /** 集内排序（小在前） */
  stageOrder: number
  createdAt: string
  updatedAt: string
}

export interface PromptInput {
  title: string
  content: string
  /** 录入时就采用了 AI 整理版时的原文留存 */
  originalContent?: string
  description?: string
  tags?: string[]
  pinned?: boolean
  /** 卡片类型；缺省为提示词 */
  kind?: PromptKind
  /** 归属集（传入则追加为该集末位阶段） */
  groupId?: number
}

export interface PromptPatch {
  title?: string
  content?: string
  /** 首次整理时的原文留存（仅当库中 original_content 为空才写入） */
  originalContent?: string
  description?: string
  tags?: string[]
  pinned?: boolean
  /** 改卡片类型 */
  kind?: PromptKind
  /** 移入集（追加末位）/ 移出集（null） */
  groupId?: number | null
  /** 显式排序值（上移/下移交换用） */
  stageOrder?: number
}

/** 提示词集（一个主题下多阶段提示词的聚合壳）。 */
export interface PromptGroup {
  id: number
  name: string
  description: string
  tags: string[]
  createdAt: string
}

// --- 3. 行映射 ---

interface PromptRow {
  id: number
  title: string
  content: string
  original_content: string
  description: string
  tags: string
  pinned: number
  kind: string
  group_id: number | null
  stage_order: number
  created_at: string
  updated_at: string
}

interface GroupRow {
  id: number
  name: string
  description: string
  tags: string
  created_at: string
}

/** 行记录 → 对外 Prompt（tags 拆数组、pinned 转 boolean、kind 非法值回落提示词）。 */
function toPrompt(r: PromptRow): Prompt {
  return {
    id: r.id,
    title: r.title,
    content: r.content,
    originalContent: r.original_content ?? '',
    description: r.description,
    tags: r.tags ? r.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
    pinned: r.pinned === 1,
    kind: isPromptKind(r.kind) ? r.kind : 'prompt',
    groupId: r.group_id ?? null,
    stageOrder: r.stage_order ?? 0,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }
}

/** 行记录 → 对外 PromptGroup。 */
function toGroup(r: GroupRow): PromptGroup {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    tags: r.tags ? r.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
    createdAt: r.created_at
  }
}

/** 标签数组 → 逗号分隔串（去重、去空白、截长度）。 */
function joinTags(tags?: string[]): string {
  if (!tags) return ''
  return [...new Set(tags.map((t) => t.trim().slice(0, 30)).filter(Boolean))].join(',')
}

/** 单条按 id 取。 */
function getRow(id: number): PromptRow | undefined {
  return db.prepare('SELECT * FROM prompts WHERE id = ?').get(id) as PromptRow | undefined
}

// --- 4. CRUD ---

/** 列出全部提示词（置顶在前，其余按最近编辑倒序）。 */
export function listPrompts(): Prompt[] {
  return (
    db.prepare('SELECT * FROM prompts ORDER BY pinned DESC, updated_at DESC, id DESC').all() as PromptRow[]
  ).map(toPrompt)
}

/** 按 id 取单条提示词。 */
export function getPrompt(id: number): Prompt | undefined {
  const r = getRow(id)
  return r ? toPrompt(r) : undefined
}

/** 集内当前最大 stage_order（空集返回 0）。 */
function maxStageOrder(groupId: number): number {
  const r = db
    .prepare('SELECT COALESCE(MAX(stage_order), 0) AS m FROM prompts WHERE group_id = ?')
    .get(groupId) as { m: number }
  return r.m
}

/** 新增卡片（各字段截断入库；originalContent 仅在非空时留存；带 groupId 追加为末位阶段）。 */
export function createPrompt(input: PromptInput): Prompt {
  const groupId = input.groupId ?? null
  const info = db
    .prepare(
      'INSERT INTO prompts (title, content, original_content, description, tags, pinned, kind, group_id, stage_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      input.title.trim().slice(0, 120),
      input.content.slice(0, 60_000),
      (input.originalContent ?? '').slice(0, 60_000),
      (input.description ?? '').trim().slice(0, 500),
      joinTags(input.tags),
      input.pinned ? 1 : 0,
      input.kind ?? 'prompt',
      groupId,
      groupId ? maxStageOrder(groupId) + 1 : 0
    )
  return getPrompt(info.lastInsertRowid as number)!
}

/** 按传入字段动态更新提示词（未传字段不动），返回更新后记录。 */
export function updatePrompt(id: number, patch: PromptPatch): Prompt | undefined {
  const sets: string[] = []
  const params: (string | number)[] = []
  if (patch.title !== undefined) {
    sets.push('title = ?')
    params.push(patch.title.trim().slice(0, 120))
  }
  if (patch.content !== undefined) {
    sets.push('content = ?')
    params.push(patch.content.slice(0, 60_000))
  }
  // 原文留存只补一次：已有原文（整理过）不覆盖，保证「原文=最初粘贴版」
  if (patch.originalContent !== undefined && patch.originalContent !== '') {
    sets.push("original_content = CASE WHEN original_content = '' THEN ? ELSE original_content END")
    params.push(patch.originalContent.slice(0, 60_000))
  }
  if (patch.description !== undefined) {
    sets.push('description = ?')
    params.push(patch.description.trim().slice(0, 500))
  }
  if (patch.tags !== undefined) {
    sets.push('tags = ?')
    params.push(joinTags(patch.tags))
  }
  if (patch.pinned !== undefined) {
    sets.push('pinned = ?')
    params.push(patch.pinned ? 1 : 0)
  }
  if (patch.kind !== undefined) {
    sets.push('kind = ?')
    params.push(patch.kind)
  }
  // 集归属：显式带 stageOrder 用之（上移/下移交换），否则移入时追加为末位
  if (patch.groupId !== undefined) {
    if (patch.groupId === null) {
      sets.push('group_id = NULL')
    } else {
      sets.push('group_id = ?')
      params.push(patch.groupId)
      if (patch.stageOrder === undefined) patch.stageOrder = maxStageOrder(patch.groupId) + 1
    }
  }
  if (patch.stageOrder !== undefined) {
    sets.push('stage_order = ?')
    params.push(patch.stageOrder)
  }
  if (sets.length === 0) return getPrompt(id)
  sets.push("updated_at = datetime('now', 'localtime')")
  params.push(id)
  db.prepare(`UPDATE prompts SET ${sets.join(', ')} WHERE id = ?`).run(...params)
  return getPrompt(id)
}

/** 应用 AI 整理版：content 换新，原文只在首次整理时留存（再整理不丢最初原文）。 */
export function applyFormatted(id: number, formatted: string): Prompt | undefined {
  db.prepare(
    `UPDATE prompts SET
       original_content = CASE WHEN original_content = '' THEN content ELSE original_content END,
       content = ?,
       updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(formatted.slice(0, 60_000), id)
  return getPrompt(id)
}

/** 恢复原格式：content 回最初原文并清空留存；不存在返回 undefined，未整理幂等返回当前。 */
export function restorePrompt(id: number): Prompt | undefined {
  const r = getRow(id)
  if (!r) return undefined
  if (r.original_content !== '') {
    db.prepare(
      `UPDATE prompts SET
         content = original_content,
         original_content = '',
         updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(id)
  }
  return getPrompt(id)
}

/** 按 id 删除提示词。 */
export function deletePrompt(id: number): void {
  db.prepare('DELETE FROM prompts WHERE id = ?').run(id)
}

/** 全库已有标签集合（AI 分析的候选标签池）。 */
export function allPromptTags(): string[] {
  const rows = db.prepare('SELECT tags FROM prompts').all() as { tags: string }[]
  const set = new Set<string>()
  for (const r of rows) {
    for (const t of r.tags ? r.tags.split(',') : []) {
      const v = t.trim()
      if (v) set.add(v)
    }
  }
  // 集标签也进候选池
  const gRows = db.prepare('SELECT tags FROM prompt_groups').all() as { tags: string }[]
  for (const r of gRows) {
    for (const t of r.tags ? r.tags.split(',') : []) {
      const v = t.trim()
      if (v) set.add(v)
    }
  }
  return [...set].sort()
}

// --- 5. 提示词集 CRUD ---

/** 全部集（按创建时间倒序）。 */
export function listGroups(): PromptGroup[] {
  return (
    db.prepare('SELECT * FROM prompt_groups ORDER BY id DESC').all() as GroupRow[]
  ).map(toGroup)
}

/** 新建集，返回完整记录。 */
export function createGroup(name: string, description?: string, tags?: string[]): PromptGroup {
  const info = db
    .prepare('INSERT INTO prompt_groups (name, description, tags) VALUES (?, ?, ?)')
    .run(name.trim().slice(0, 120), (description ?? '').trim().slice(0, 500), joinTags(tags))
  const r = db.prepare('SELECT * FROM prompt_groups WHERE id = ?').get(info.lastInsertRowid) as GroupRow
  return toGroup(r)
}

/** 按传入字段更新集（未传字段不动）。 */
export function updateGroup(
  id: number,
  patch: { name?: string; description?: string; tags?: string[] }
): PromptGroup | undefined {
  const sets: string[] = []
  const params: (string | number)[] = []
  if (patch.name !== undefined && patch.name.trim()) {
    sets.push('name = ?')
    params.push(patch.name.trim().slice(0, 120))
  }
  if (patch.description !== undefined) {
    sets.push('description = ?')
    params.push(patch.description.trim().slice(0, 500))
  }
  if (patch.tags !== undefined) {
    sets.push('tags = ?')
    params.push(joinTags(patch.tags))
  }
  if (sets.length === 0) {
    const cur = db.prepare('SELECT * FROM prompt_groups WHERE id = ?').get(id) as GroupRow | undefined
    return cur ? toGroup(cur) : undefined
  }
  params.push(id)
  db.prepare(`UPDATE prompt_groups SET ${sets.join(', ')} WHERE id = ?`).run(...params)
  const r = db.prepare('SELECT * FROM prompt_groups WHERE id = ?').get(id) as GroupRow | undefined
  return r ? toGroup(r) : undefined
}

/** 删除集：子项自动解绑变回散提示词（不级联删除内容）。 */
export function deleteGroup(id: number): void {
  db.prepare('UPDATE prompts SET group_id = NULL WHERE group_id = ?').run(id)
  db.prepare('DELETE FROM prompt_groups WHERE id = ?').run(id)
}
