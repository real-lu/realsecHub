/**
 * 批量减标签：对每条收藏调 analyze 端点（AI 重新分析），
 * 只把 AI 给出的 tags 应用回去（PATCH 部分更新，名称/描述/图标保持现状零抖动）。
 * AI 失败或返回空标签的条目保留原值。
 * 跑完输出：前后标签总数对比 + 孤儿归组映射报告。
 * 用法：BASE=http://localhost:3000 node scripts/reanalyze-links.mjs [并发数]
 */

const BASE = process.env.BASE ?? 'http://localhost:3000'
const CONCURRENCY = Number(process.argv[2] ?? 4)

const { links } = await fetch(`${BASE}/api/tools/links`).then((r) => r.json())
const { mappings } = await fetch(`${BASE}/api/tools/links/tag-groups`).then((r) => r.json())
const beforeCount = links.reduce((n, l) => n + l.tags.length, 0)
console.log(`共 ${links.length} 条 / 现有标签总数 ${beforeCount}，并发 ${CONCURRENCY} 开始减标签…`)

let done = 0
let updated = 0
const skipped = []

async function worker() {
  // shift 消费共享队列（JS 单线程，无竞态），避免多 worker 重复处理
  while (queue.length) {
    const link = queue.shift()
    try {
      const a = await fetch(`${BASE}/api/tools/links/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: link.url })
      }).then((r) => r.json())

      if (!a.aiOk || !Array.isArray(a.tags) || a.tags.length === 0) {
        skipped.push(`${link.name}（${a.message || 'AI 未返回标签'}）`)
      } else {
        const same =
          a.tags.length === link.tags.length && a.tags.every((t, i) => t === link.tags[i])
        if (same) {
          // AI 认为现有标签已合适，不动
        } else {
          const res = await fetch(`${BASE}/api/tools/links/${link.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tags: a.tags.slice(0, 1) })
          })
          if (!res.ok) skipped.push(`${link.name}（PATCH ${res.status}）`)
          else {
            updated++
            console.log(`  ${link.name}: [${link.tags.join(',')}] → [${a.tags.slice(0, 1).join(',')}]`)
          }
        }
      }
    } catch (e) {
      skipped.push(`${link.name}（${e.message?.slice(0, 60)}）`)
    }
    done++
    if (done % 10 === 0) console.log(`进度 ${done}/${links.length}`)
  }
}

const queue = [...links]
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))

const after = await fetch(`${BASE}/api/tools/links`).then((r) => r.json())
const afterCount = after.links.reduce((n, l) => n + l.tags.length, 0)
console.log(`完成：更新 ${updated} 条，保留 ${done - updated - skipped.length} 条，跳过 ${skipped.length} 条`)
console.log(`标签总数：${beforeCount} → ${afterCount}`)
for (const s of skipped) console.log(`  跳过：${s}`)

// 孤儿归组映射：覆盖表里的标签已不被任何收藏使用
const usedTags = new Set(after.links.flatMap((l) => l.tags))
const orphans = mappings.filter((m) => !usedTags.has(m.tag))
if (orphans.length) {
  console.log('孤儿归组映射（标签已无站点使用，可考虑清理）：')
  for (const o of orphans) console.log(`  ${o.tag} → ${o.groupName}`)
} else {
  console.log('无孤儿归组映射')
}
