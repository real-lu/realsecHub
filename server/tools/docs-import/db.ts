/**
 * 网址收录文档 —— 数据层（better-sqlite3 单例 + CRUD）。
 * 库文件 .data/docs-import.db，单表 docs_imports，收录内容与 content/ 静态文档双轨并存。
 */

import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

// --- 1. 连接（模块级单例） ---
const dataDir = path.join(process.cwd(), '.data')
mkdirSync(dataDir, { recursive: true })
const db = new Database(path.join(dataDir, 'docs-import.db'))
db.pragma('journal_mode = WAL')

db.exec(`
  CREATE TABLE IF NOT EXISTS docs_imports (
    slug        TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    content     TEXT NOT NULL,
    source_url  TEXT NOT NULL UNIQUE,
    translated  INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )
`)

// PDF 提取图片（BLOB 入库，删文档联动清理）
db.exec(`
  CREATE TABLE IF NOT EXISTS docs_import_assets (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    slug       TEXT NOT NULL,
    name       TEXT NOT NULL,
    mime       TEXT NOT NULL DEFAULT 'image/png',
    page       INTEGER NOT NULL DEFAULT 0,
    bytes      BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    UNIQUE(slug, name)
  )
`)

export interface ImportedDoc {
  slug: string
  title: string
  content: string
  sourceUrl: string
  translated: boolean
  createdAt: string
}

/** 原文链接是否已收录（UNIQUE 兜底前的友好预检）。 */
export function hasSourceUrl(url: string): boolean {
  return !!db.prepare('SELECT 1 FROM docs_imports WHERE source_url = ?').get(url.trim())
}

/** 插入收录文档；slug 冲突时抛错由调用方处理。 */
export function insertDoc(d: {
  slug: string
  title: string
  content: string
  sourceUrl: string
  translated: boolean
}): void {
  db.prepare(
    'INSERT INTO docs_imports (slug, title, content, source_url, translated) VALUES (?, ?, ?, ?, ?)'
  ).run(d.slug, d.title, d.content, d.sourceUrl, d.translated ? 1 : 0)
}

/** 收录列表（不含正文，按收录时间倒序）。 */
export function listDocs(): Omit<ImportedDoc, 'content'>[] {
  const rows = db
    .prepare('SELECT slug, title, source_url, translated, created_at FROM docs_imports ORDER BY created_at DESC, slug DESC')
    .all() as { slug: string; title: string; source_url: string; translated: number; created_at: string }[]
  return rows.map((r) => ({
    slug: r.slug,
    title: r.title,
    sourceUrl: r.source_url,
    translated: !!r.translated,
    createdAt: r.created_at
  }))
}

/** 批量写入 PDF 提取图片（事务；slug/name 冲突行跳过不报错）。 */
export function insertAssets(
  slug: string,
  imgs: { name: string; page: number; data: Uint8Array }[]
): void {
  if (!imgs.length) return
  const stmt = db.prepare(
    'INSERT OR IGNORE INTO docs_import_assets (slug, name, page, bytes) VALUES (?, ?, ?, ?)'
  )
  const run = db.transaction(() => {
    for (const img of imgs) stmt.run(slug, img.name, img.page, Buffer.from(img.data))
  })
  run()
}

/** 取单张收录图片（静态端点用）。 */
export function getAsset(slug: string, name: string): { mime: string; bytes: Buffer } | null {
  const r = db
    .prepare('SELECT mime, bytes FROM docs_import_assets WHERE slug = ? AND name = ?')
    .get(slug.trim(), name.trim()) as { mime: string; bytes: Buffer } | undefined
  return r ? { mime: r.mime, bytes: r.bytes } : null
}

/** 按 slug 删除收录文档（含图片，事务保证两表同删）；返回是否确实删除了一行。 */
export function deleteDocBySlug(slug: string): boolean {
  const run = db.transaction(() => {
    const r = db.prepare('DELETE FROM docs_imports WHERE slug = ?').run(slug.trim())
    db.prepare('DELETE FROM docs_import_assets WHERE slug = ?').run(slug.trim())
    return r.changes > 0
  })
  return run()
}

/** 按 slug 取整篇（详情渲染用）。 */
export function getDocBySlug(slug: string): ImportedDoc | null {
  const r = db.prepare('SELECT * FROM docs_imports WHERE slug = ?').get(slug.trim()) as {
    slug: string
    title: string
    content: string
    source_url: string
    translated: number
    created_at: string
  } | undefined
  if (!r) return null
  return {
    slug: r.slug,
    title: r.title,
    content: r.content,
    sourceUrl: r.source_url,
    translated: !!r.translated,
    createdAt: r.created_at
  }
}
