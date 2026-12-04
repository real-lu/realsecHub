/**
 * 导航收藏 —— 数据层（better-sqlite3 单例 + CRUD）。
 * 库文件 .data/links.db，单表 links，建表语句见 initSql。
 * tags 以逗号分隔存储，对外映射为字符串数组。
 */

import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { categoryOf } from '#shared/link-categories'

// --- 1. 连接（模块级单例） ---
const dataDir = path.join(process.cwd(), '.data')
mkdirSync(dataDir, { recursive: true })
const db = new Database(path.join(dataDir, 'links.db'))
db.pragma('journal_mode = WAL')

db.exec(`
  CREATE TABLE IF NOT EXISTS links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    favicon TEXT NOT NULL DEFAULT '',
    pinned INTEGER NOT NULL DEFAULT 0,
    link_group TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  -- 标签自定义分组覆盖（只存与 shared/link-categories.ts 配置不同的项；缺省走配置，都没有归「其他」）
  CREATE TABLE IF NOT EXISTS link_tag_groups (
    tag TEXT PRIMARY KEY,
    group_name TEXT NOT NULL
  );

  -- 显式分组：hidden=0 为用户创建的自定义组（可空组），hidden=1 为被隐藏的内置组
  CREATE TABLE IF NOT EXISTS link_groups (
    name TEXT PRIMARY KEY,
    hidden INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  -- 分组排序（全量可见组的 seq；「其他」不入表恒末）
  CREATE TABLE IF NOT EXISTS link_group_order (
    name TEXT PRIMARY KEY,
    seq REAL NOT NULL
  );
`)

// 老库迁移：links 表缺 pinned / link_group 列时补上（CREATE IF NOT EXISTS 不会改已有表）
{
  const cols = (db.prepare('PRAGMA table_info(links)').all() as { name: string }[]).map((c) => c.name)
  if (!cols.includes('pinned')) {
    db.exec('ALTER TABLE links ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0')
  }
  if (!cols.includes('link_group')) {
    db.exec("ALTER TABLE links ADD COLUMN link_group TEXT NOT NULL DEFAULT ''")
  }
}

// --- 2. 类型 ---

export interface Link {
  id: number
  name: string
  url: string
  description: string
  tags: string[]
  favicon: string
  pinned: boolean
  /** 站点级显式分组；空串 = 按标签自动推断 */
  group: string
  createdAt: string
}

export interface LinkInput {
  name: string
  url: string
  description?: string
  tags?: string[]
  favicon?: string
  pinned?: boolean
  /** 站点级显式分组；缺省 = 自动推断 */
  group?: string
}

// --- 3. 行映射 ---

interface LinkRow {
  id: number
  name: string
  url: string
  description: string
  tags: string
  favicon: string
  pinned: number
  link_group: string
  created_at: string
}

/** 行记录 → 对外 Link（tags 拆数组、pinned 转 boolean）。 */
function toLink(r: LinkRow): Link {
  return {
    id: r.id,
    name: r.name,
    url: r.url,
    description: r.description,
    tags: r.tags ? r.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
    favicon: r.favicon,
    pinned: r.pinned === 1,
    group: r.link_group ?? '',
    createdAt: r.created_at
  }
}

/** 标签数组 → 逗号分隔串（去重、去空白、截长度）。 */
function joinTags(tags?: string[]): string {
  if (!tags) return ''
  return [...new Set(tags.map((t) => t.trim().slice(0, 30)).filter(Boolean))].join(',')
}

// --- 4. CRUD ---

/** 列出全部站点（置顶在前，其余按创建序）。 */
export function listLinks(): Link[] {
  return (db.prepare('SELECT * FROM links ORDER BY pinned DESC, id ASC').all() as LinkRow[]).map(toLink)
}

/** 按 id 取单条站点。 */
export function getLink(id: number): Link | undefined {
  const r = db.prepare('SELECT * FROM links WHERE id = ?').get(id) as LinkRow | undefined
  return r ? toLink(r) : undefined
}

/** 判断 URL 是否已收藏过（新增去重用）。 */
export function urlExists(url: string): boolean {
  return !!db.prepare('SELECT 1 FROM links WHERE url = ?').get(url)
}

/** 新增站点（各字段截断入库），返回完整记录。 */
export function createLink(input: LinkInput): Link {
  const info = db
    .prepare('INSERT INTO links (name, url, description, tags, favicon, pinned, link_group) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(
      input.name.trim().slice(0, 120),
      input.url.trim().slice(0, 500),
      (input.description ?? '').trim().slice(0, 500),
      joinTags(input.tags),
      (input.favicon ?? '').trim().slice(0, 500),
      input.pinned ? 1 : 0,
      (input.group ?? '').trim().slice(0, 20)
    )
  return getLink(info.lastInsertRowid as number)!
}

export interface LinkPatch {
  name?: string
  url?: string
  description?: string
  tags?: string[]
  favicon?: string
  pinned?: boolean
  /** 站点级显式分组；空串 = 清除显式分组回自动推断 */
  group?: string
}

/** 按传入字段动态更新站点（未传字段不动），返回更新后记录。 */
export function updateLink(id: number, patch: LinkPatch): Link | undefined {
  const sets: string[] = []
  const params: (string | number)[] = []
  if (patch.name !== undefined) {
    sets.push('name = ?')
    params.push(patch.name.trim().slice(0, 120))
  }
  if (patch.url !== undefined) {
    sets.push('url = ?')
    params.push(patch.url.trim().slice(0, 500))
  }
  if (patch.description !== undefined) {
    sets.push('description = ?')
    params.push(patch.description.trim().slice(0, 500))
  }
  if (patch.tags !== undefined) {
    sets.push('tags = ?')
    params.push(joinTags(patch.tags))
  }
  if (patch.favicon !== undefined) {
    sets.push('favicon = ?')
    params.push(patch.favicon.trim().slice(0, 500))
  }
  if (patch.pinned !== undefined) {
    sets.push('pinned = ?')
    params.push(patch.pinned ? 1 : 0)
  }
  if (patch.group !== undefined) {
    sets.push('link_group = ?')
    params.push(patch.group.trim().slice(0, 20))
  }
  if (sets.length === 0) return getLink(id)
  params.push(id)
  db.prepare(`UPDATE links SET ${sets.join(', ')} WHERE id = ?`).run(...params)
  return getLink(id)
}

/** 按 id 删除站点。 */
export function deleteLink(id: number): void {
  db.prepare('DELETE FROM links WHERE id = ?').run(id)
}

/** 组被隐藏/删除时：清空站点的显式分组（回落标签自动推断）。 */
export function clearLinksGroup(groupName: string): number {
  return db.prepare("UPDATE links SET link_group = '' WHERE link_group = ?").run(groupName.trim().slice(0, 20)).changes
}

/** 组改名时：同步站点的显式分组字段。 */
export function renameLinksGroup(oldName: string, newName: string): number {
  return db
    .prepare('UPDATE links SET link_group = ? WHERE link_group = ?')
    .run(newName.trim().slice(0, 20), oldName.trim().slice(0, 20)).changes
}

/** 全库已有标签集合（AI 分析的候选标签池数据源之一）。 */
export function allTags(): string[] {
  const rows = db.prepare('SELECT tags FROM links').all() as { tags: string }[]
  const set = new Set<string>()
  for (const r of rows) {
    for (const t of r.tags ? r.tags.split(',') : []) {
      const v = t.trim()
      if (v) set.add(v)
    }
  }
  return [...set].sort()
}

/** 标签重命名：全库遍历替换（小写匹配，返回受影响站数），并把生效分组一并迁到新名。重名由调用方校验。 */
export function renameTag(oldName: string, newName: string): number {
  const rows = db.prepare('SELECT id, tags FROM links').all() as { id: number; tags: string }[]
  const oldLower = oldName.trim().toLowerCase()
  const newTrim = newName.trim()
  const newLower = newTrim.toLowerCase()
  let changed = 0
  const update = db.prepare('UPDATE links SET tags = ? WHERE id = ?')
  db.transaction(() => {
    for (const r of rows) {
      const tags = r.tags ? r.tags.split(',').map((t) => t.trim()) : []
      let touched = false
      const next = tags.map((t) => {
        if (t.toLowerCase() === oldLower) {
          touched = true
          return newTrim
        }
        return t
      })
      if (touched) {
        update.run([...new Set(next)].filter(Boolean).join(','), r.id)
        changed++
      }
    }
    // 分组保持：改名只改名字，归属不动（覆盖表迁移 / 内置组回填，双保险防归「其他」）
    const overrides = db.prepare('SELECT tag, group_name FROM link_tag_groups').all() as {
      tag: string
      group_name: string
    }[]
    const oldOverride = overrides.find((o) => o.tag.toLowerCase() === oldLower)
    const newOverride = overrides.find((o) => o.tag.toLowerCase() === newLower)
    if (oldOverride && newOverride) {
      // 新名已有覆盖（大小写变体）：保留新名行，清掉旧名行防死数据
      if (oldOverride.tag !== newOverride.tag) {
        db.prepare('DELETE FROM link_tag_groups WHERE tag = ?').run(oldOverride.tag)
      }
    } else if (oldOverride) {
      db.prepare('UPDATE link_tag_groups SET tag = ? WHERE tag = ?').run(newTrim, oldOverride.tag)
    } else if (categoryOf(oldName)) {
      // 原分组来自内置配置：为新名补覆盖行锁定原分组；原属「其他」则无需行
      db.prepare('INSERT INTO link_tag_groups (tag, group_name) VALUES (?, ?)').run(
        newTrim,
        categoryOf(oldName)!.name
      )
    }
  })()
  return changed
}

// --- 5. 标签自定义分组覆盖 ---

export interface TagGroupOverride {
  tag: string
  groupName: string
}

/** 列出全部「标签→分组」覆盖记录。 */
export function listTagGroupOverrides(): TagGroupOverride[] {
  const rows = db.prepare('SELECT tag, group_name FROM link_tag_groups ORDER BY tag').all() as {
    tag: string
    group_name: string
  }[]
  return rows.map((r) => ({ tag: r.tag, groupName: r.group_name }))
}

/** 设置/覆盖某标签的归属分组。 */
export function setTagGroupOverride(tag: string, groupName: string): void {
  db.prepare('INSERT OR REPLACE INTO link_tag_groups (tag, group_name) VALUES (?, ?)').run(
    tag.trim().slice(0, 30),
    groupName.trim().slice(0, 20)
  )
}

/** 删除某标签的覆盖（恢复配置默认归属）。 */
export function deleteTagGroupOverride(tag: string): void {
  db.prepare('DELETE FROM link_tag_groups WHERE tag = ?').run(tag.trim().slice(0, 30))
}

/** 组重命名（仅作用于自定义覆盖记录，返回受影响行数）。 */
export function renameGroupOverride(oldName: string, newName: string): number {
  return db
    .prepare('UPDATE link_tag_groups SET group_name = ? WHERE group_name = ?')
    .run(newName.trim().slice(0, 20), oldName.trim().slice(0, 20)).changes
}

/** 删除某自定义分组（组内标签恢复默认归属），返回受影响行数。 */
export function deleteGroupOverrides(groupName: string): number {
  return db.prepare('DELETE FROM link_tag_groups WHERE group_name = ?').run(groupName.trim().slice(0, 20)).changes
}

// --- 6. 显式分组（自定义空组 + 隐藏内置组） ---

export interface LinkGroup {
  name: string
  hidden: boolean
}

/** 列出显式分组（hidden=0 自定义组 + hidden=1 被隐藏的内置组）。 */
export function listGroups(): LinkGroup[] {
  const rows = db.prepare('SELECT name, hidden FROM link_groups ORDER BY created_at, name').all() as {
    name: string
    hidden: number
  }[]
  return rows.map((r) => ({ name: r.name, hidden: r.hidden === 1 }))
}

/** 创建自定义空组（重名由调用方校验）。 */
export function createGroup(name: string): void {
  db.prepare('INSERT INTO link_groups (name) VALUES (?)').run(name.trim().slice(0, 20))
}

/** 隐藏内置组（hidden=1，可恢复）。 */
export function hideGroup(name: string): void {
  db.prepare('INSERT OR REPLACE INTO link_groups (name, hidden) VALUES (?, 1)').run(name.trim().slice(0, 20))
}

/** 恢复被隐藏的内置组（删除 hidden 行）。 */
export function restoreGroup(name: string): void {
  db.prepare("DELETE FROM link_groups WHERE name = ? AND hidden = 1").run(name.trim().slice(0, 20))
}

/** 自定义组改名（link_groups 行；返回受影响行数）。 */
export function renameGroupRow(oldName: string, newName: string): number {
  return db
    .prepare('UPDATE link_groups SET name = ? WHERE name = ? AND hidden = 0')
    .run(newName.trim().slice(0, 20), oldName.trim().slice(0, 20)).changes
}

/** 删除自定义组的 link_groups 行（配合 deleteGroupOverrides 使用）。 */
export function deleteGroupRow(name: string): void {
  db.prepare('DELETE FROM link_groups WHERE name = ?').run(name.trim().slice(0, 20))
}

// --- 7. 分组排序（全量可见组；「其他」恒末不入表） ---

export interface GroupOrderRow {
  name: string
  seq: number
}

/** 读分组排序（seq 升序）。 */
export function listGroupOrder(): GroupOrderRow[] {
  return db.prepare('SELECT name, seq FROM link_group_order ORDER BY seq').all() as GroupOrderRow[]
}

/** 全量重写排序（调用方已校验组集合与当前一致，逐行 UPSERT）。 */
export function setGroupOrder(names: string[]): void {
  const upsert = db.prepare('INSERT OR REPLACE INTO link_group_order (name, seq) VALUES (?, ?)')
  db.transaction(() => {
    names.forEach((name, i) => upsert.run(name.trim().slice(0, 20), i))
  })()
}

/** 单行 UPSERT 排序（新组尾插 / restore 中值插入用）。 */
export function upsertGroupOrder(name: string, seq: number): void {
  db.prepare('INSERT OR REPLACE INTO link_group_order (name, seq) VALUES (?, ?)').run(name.trim().slice(0, 20), seq)
}

/** 组改名后同步排序表行名。 */
export function renameGroupOrderRow(oldName: string, newName: string): void {
  db.prepare('UPDATE link_group_order SET name = ? WHERE name = ?').run(newName.trim().slice(0, 20), oldName.trim().slice(0, 20))
}

/** 删除排序表行（组被隐藏/删除时调用）。 */
export function deleteGroupOrderRow(name: string): void {
  db.prepare('DELETE FROM link_group_order WHERE name = ?').run(name.trim().slice(0, 20))
}

/** 当前最大 seq（新组尾插取 max+1，空表返回 -1）。 */
export function maxGroupOrderSeq(): number {
  const r = db.prepare('SELECT MAX(seq) AS m FROM link_group_order').get() as { m: number | null }
  return r.m ?? -1
}
