// GitHub 过去一年贡献热力数据：聚合公开贡献服务，返回天粒度数据和统计值，带 10 分钟服务端缓存
import { defineEventHandler } from 'h3'
import undiciPkg from 'undici'
import { assertPublicUrl, readTextCapped, safeDirectAgent } from '../../utils/safe-url'

const { fetch: undiciFetch, ProxyAgent } = undiciPkg

interface ContributionDay {
  date: string
  count: number
  level: number
}

interface GitHubContributions {
  total: number
  activeDays: number
  longestStreak: number
  firstDate: string
  lastDate: string
  days: ContributionDay[]
}

const SOURCE_URL = 'https://github-contributions-api.jogruber.de/v4/real-lu?y=last'
const CACHE_TTL = 10 * 60 * 1000
const fetchDispatcher = process.env.FETCH_PROXY ? new ProxyAgent(process.env.FETCH_PROXY) : undefined
let cache: { at: number; payload: GitHubContributions } | null = null

/** 根据连续的天粒度贡献记录统计总数、活跃日和最长连续活跃天数。 */
function buildStats(days: ContributionDay[]): GitHubContributions {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const total = sorted.reduce((sum, day) => sum + (Number.isFinite(day.count) ? day.count : 0), 0)
  const activeDays = sorted.filter((day) => day.count > 0).length
  let longestStreak = 0
  let currentStreak = 0
  for (const day of sorted) {
    currentStreak = day.count > 0 ? currentStreak + 1 : 0
    longestStreak = Math.max(longestStreak, currentStreak)
  }

  return {
    total,
    activeDays,
    longestStreak,
    firstDate: sorted[0]?.date ?? '',
    lastDate: sorted.at(-1)?.date ?? '',
    days: sorted
  }
}

/** 外部贡献服务首次不可用时，生成最近一年全零骨架，保证热力图布局仍可用。 */
function buildEmptyYear(): GitHubContributions {
  const last = new Date()
  const start = new Date(last)
  start.setDate(start.getDate() - 370)
  const days: ContributionDay[] = Array.from({ length: 371 }, (_, index) => {
    const date = new Date(start)
    date.setDate(date.getDate() + index)
    const yyyy = String(date.getFullYear()).padStart(4, '0')
    const mm = String(date.getMonth() + 1).padStart(2, '0')
    const dd = String(date.getDate()).padStart(2, '0')
    return { date: `${yyyy}-${mm}-${dd}`, count: 0, level: 0 }
  })
  return buildStats(days)
}

/** 抓取公开贡献记录；失败时返回上一次成功数据，首次失败则返回空热力图。 */
export default defineEventHandler(async (): Promise<GitHubContributions> => {
  if (cache && Date.now() - cache.at < CACHE_TTL) return cache.payload

  try {
    await assertPublicUrl(SOURCE_URL)
    const response = await undiciFetch(SOURCE_URL, {
      headers: {
        accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 realsecHub'
      },
      signal: AbortSignal.timeout(6000),
      redirect: 'follow',
      dispatcher: fetchDispatcher ?? safeDirectAgent
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const raw = await readTextCapped(response, 200_000)
    const parsed = JSON.parse(raw) as { contributions?: ContributionDay[] }
    if (!Array.isArray(parsed.contributions) || parsed.contributions.length === 0) {
      throw new Error('贡献数据为空')
    }

    const days = parsed.contributions
      .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date) && Number.isFinite(day.count))
      .map((day) => ({
        date: day.date,
        count: Math.max(0, Math.floor(day.count)),
        level: Math.min(4, Math.max(0, Math.floor(day.level ?? 0)))
      }))
    if (days.length === 0) throw new Error('贡献数据格式不合法')

    cache = { at: Date.now(), payload: buildStats(days) }
  } catch {
    // 外部服务或 GitHub 暂时不可用时保留旧值；首次失败返回空数据，不让首页挂掉。
  }

  return cache?.payload ?? buildEmptyYear()
})
