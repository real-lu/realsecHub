/**
 * 一次性幂等导入：scripts/links-seed.json → .data/links.db（URL 重复则跳过）。
 * 用法：node scripts/import-links.mjs
 */

import Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const dataDir = path.join(process.cwd(), '.data')
const db = new Database(path.join(dataDir, 'links.db'))
db.pragma('journal_mode = WAL')

// 建表（与 server/tools/links/db.ts 保持一致，幂等）
db.exec(`
  CREATE TABLE IF NOT EXISTS links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    favicon TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`)

const seed = JSON.parse(readFileSync(path.join(process.cwd(), 'scripts/links-seed.json'), 'utf8'))

const stmt = db.prepare(
  'INSERT OR IGNORE INTO links (name, url, description, tags, favicon) VALUES (?, ?, ?, ?, ?)'
)

let inserted = 0
for (const item of seed) {
  const info = stmt.run(
    String(item.name || '').slice(0, 120),
    String(item.url || '').slice(0, 500),
    String(item.description || '').slice(0, 500),
    Array.isArray(item.tags) ? item.tags.join(',') : '',
    String(item.favicon || '').slice(0, 500)
  )
  if (info.changes > 0) inserted++
}

const total = db.prepare('SELECT COUNT(*) AS c FROM links').get().c
console.log(`导入完成：新插入 ${inserted} 条（重复跳过 ${seed.length - inserted} 条），当前共 ${total} 条`)
