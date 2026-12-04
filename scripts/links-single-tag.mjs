/**
 * 一次性迁移：一站一标签（用户决策 2026-11-08）。
 * 多标签站点 tags 收敛为第一个标签；单标签条目不动（幂等，可重复跑）。
 * 跑完输出前后统计 + 孤儿归组映射检查。
 */
import Database from 'better-sqlite3'
import path from 'node:path'

const db = new Database(path.join(process.cwd(), '.data', 'links.db'))
db.pragma('journal_mode = WAL')

const rows = db.prepare('SELECT id, name, tags FROM links ORDER BY id').all()
const splitTags = (s) => s.split(',').map((t) => t.trim()).filter(Boolean)
const multi = rows.filter((r) => splitTags(r.tags).length > 1)
const beforeCount = rows.reduce((n, r) => n + splitTags(r.tags).length, 0)

const update = db.prepare('UPDATE links SET tags = ? WHERE id = ?')
db.transaction(() => {
  for (const r of multi) {
    update.run(splitTags(r.tags)[0], r.id)
  }
})()

const after = db.prepare('SELECT tags FROM links').all()
const afterCount = after.reduce((n, r) => n + splitTags(r.tags).length, 0)
const usedTags = new Set(after.flatMap((r) => splitTags(r.tags)))

console.log(`站点 ${rows.length} 条，其中多标签 ${multi.length} 条已收敛为第一个标签`)
console.log(`标签总数：${beforeCount} → ${afterCount}；唯一标签 ${usedTags.size} 个`)
for (const r of multi) {
  console.log(`  #${r.id} ${r.name}: 「${r.tags}」→「${splitTags(r.tags)[0]}」`)
}

const orphans = db.prepare('SELECT tag FROM link_tag_groups').all().map((m) => m.tag).filter((t) => !usedTags.has(t))
console.log(orphans.length ? `孤儿归组映射：${orphans.join('、')}` : '归组映射无孤儿')

db.close()
