/**
 * 一次性重选：一站一标签的「宁大勿小」校正（用户决策 2026-11-08）。
 * 候选池 = 备份库里该站点的原有标签（不引入新词汇）；AI 从中选 1 个最能代表大方向的标签。
 * 只处理备份中多标签的站点（迁移时收敛过）；单标签站点视为已定，不动。
 * 失败/解析不出/越出候选 → 保留现值。
 *
 * 运行：ORIGIN_DB=/tmp/links-backup-proper-101826.db node --env-file=.env scripts/links-broad-tag.mjs
 */
import Database from 'better-sqlite3'
import path from 'node:path'

const API = 'http://localhost:3000'
const ORIGIN_DB = process.env.ORIGIN_DB
if (!ORIGIN_DB) {
  console.error('缺少 ORIGIN_DB（迁移前的备份库路径）')
  process.exit(1)
}
const CONCURRENCY = 4
const splitTags = (s) => (s ?? '').split(',').map((t) => t.trim()).filter(Boolean)

const origin = new Database(ORIGIN_DB, { readonly: true })
const current = new Database(path.join(process.cwd(), '.data', 'links.db'), { readonly: true })

// 备份里多标签的站点 id → 原始候选标签
const candidatesById = new Map()
for (const r of origin.prepare('SELECT id, tags FROM links').all()) {
  const tags = splitTags(r.tags)
  if (tags.length > 1) candidatesById.set(r.id, tags)
}
origin.close()

// 当前站点信息（名称/描述/现标签）
const sites = current
  .prepare('SELECT id, name, description, tags FROM links ORDER BY id')
  .all()
  .filter((r) => candidatesById.has(r.id))
  .map((r) => ({ ...r, candidates: candidatesById.get(r.id), currentTag: splitTags(r.tags)[0] }))
current.close()

console.log(`待重选 ${sites.length} 条（候选限定为各站原有标签），并发 ${CONCURRENCY}…`)

const BASE_URL = process.env.LLM_BASE_URL
const MODEL = process.env.LLM_MODEL
const API_KEY = process.env.LLM_API_KEY

// 调 LLM 从该站原有标签候选中挑一个最大方向标签（宁大勿小）
async function pickBroad(site) {
  const raw = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      stream: false,
      messages: [
        {
          role: 'system',
          content:
            '你是网站分类助手。根据网站名称与描述，从候选标签列表中选出 1 个最能代表该网站大方向的标签。' +
            '规则：宁大勿小——优先选择抽象、覆盖面大的类别词（如 组件、素材、动画、CSS、JavaScript），' +
            '而不是过于具体的细分词或风格词（如 毛玻璃、3D、渐变、微交互、拖拽）；组件类 > 风格类。' +
            '输出严格的 JSON（不要 markdown 围栏、不要多余文字）：{"tag":"选中的标签"}，必须从候选列表中选。'
        },
        {
          role: 'user',
          content: `网站名称：${site.name}\n描述：${site.description || '无'}\n候选标签：${site.candidates.join('、')}`
        }
      ]
    })
  })
  if (!raw.ok) throw new Error(`模型接口错误 ${raw.status}`)
  const json = await raw.json()
  const text = (json.choices?.[0]?.message?.content ?? '').replace(/```(?:json)?/gi, '')
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) throw new Error('无法解析 JSON')
  const tag = String(JSON.parse(text.slice(start, end + 1)).tag ?? '').trim()
  const hit = site.candidates.find((c) => c.toLowerCase() === tag.toLowerCase())
  if (!hit) throw new Error(`越出候选：${tag}`)
  return hit
}

const jobs = [...sites]
let updated = 0
const skipped = []

// 并发工作线程：循环取任务更新标签（失败计入 skipped 不中断）
async function worker() {
  while (jobs.length) {
    const site = jobs.shift()
    try {
      const tag = await pickBroad(site)
      if (tag === site.currentTag) {
        console.log(`  ${site.name}: 「${site.currentTag}」保持不变`)
        continue
      }
      const res = await fetch(`${API}/api/tools/links/${site.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tags: [tag] })
      })
      if (!res.ok) throw new Error(`PATCH ${res.status}`)
      updated++
      console.log(`  ${site.name}: 「${site.currentTag}」→「${tag}」`)
    } catch (e) {
      skipped.push(`${site.name}（${e instanceof Error ? e.message.slice(0, 60) : '未知错误'}），保留「${site.currentTag}」`)
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker))

console.log(`\n完成：更新 ${updated} / 保留原值 ${sites.length - updated}`)
if (skipped.length) console.log(`跳过：\n  ${skipped.join('\n  ')}`)

// 终态校验：唯一标签数 + 孤儿归组映射
const after = await (await fetch(`${API}/api/tools/links`)).json()
const used = new Set(after.links.flatMap((l) => l.tags))
const overrides = await (await fetch(`${API}/api/tools/links/tag-groups`)).json()
const orphans = overrides.mappings.map((m) => m.tag).filter((t) => !used.has(t))
console.log(`唯一标签 ${used.size} 个；归组映射${orphans.length ? `孤儿：${orphans.join('、')}` : '无孤儿'}`)
