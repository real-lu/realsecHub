// GitHub 过去一年贡献热力数据：走 GitHub GraphQL 官方接口，返回天粒度数据和统计值，带 10 分钟服务端缓存
import { defineEventHandler } from 'h3'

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

interface CalendarDay {
  date: string
  contributionCount: number
}

interface CalendarWeek {
  contributionDays: CalendarDay[]
}

interface GraphQLResponse {
  data?: {
    user?: {
      contributionsCollection?: {
        contributionCalendar?: {
          weeks?: CalendarWeek[]
        }
      }
    }
  }
}

const GITHUB_USER = 'real-lu'
const CACHE_TTL = 10 * 60 * 1000
const QUERY = `
  query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
      }
    }
  }
`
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

/** 官方接口首次不可用时，生成最近一年全零骨架，保证热力图布局仍可用。 */
function buildEmptyYear(): GitHubContributions {
  const last = new Date()
  const start = new Date(last)
  start.setDate(start.getDate() - 370)
  const days: ContributionDay[] = Array.from({ length: 371 }, (_, index) => {
    const date = new Date(start)
    date.setDate(date.getDate() + index)
    const yyyy = String(date.getFullYear()).padStart(4, '0')
    const mm = String(date.getMonth()).padStart(2, '0')
    const dd = String(date.getDate()).padStart(2, '0')
    return { date: `${yyyy}-${mm}-${dd}`, count: 0, level: 0 }
  })
  return buildStats(days)
}

/** 按次数近似 GitHub 档位：0 / 1-2 / 3-5 / 6-9 / 10+。 */
function levelOf(count: number): number {
  return count >= 10 ? 4 : count >= 6 ? 3 : count >= 3 ? 2 : count >= 1 ? 1 : 0
}

/** 抓取官方贡献日历；失败时返回上一次成功数据，首次失败则返回空热力图。 */
export default defineEventHandler(async (): Promise<GitHubContributions> => {
  if (cache && Date.now() - cache.at < CACHE_TTL) return cache.payload

  const token = process.env.GITHUB_TOKEN
  if (token) {
    try {
      const response = await $fetch<GraphQLResponse>('https://api.github.com/graphql', {
        method: 'POST',
        body: { query: QUERY, variables: { login: GITHUB_USER } },
        headers: { authorization: `Bearer ${token}` },
        timeout: 6000
      })
      const weeks = response.data?.user?.contributionsCollection?.contributionCalendar?.weeks
      const days = (weeks ?? [])
        .flatMap((week) => week.contributionDays ?? [])
        .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date) && Number.isFinite(day.contributionCount))
        .map((day) => ({
          date: day.date,
          count: Math.max(0, Math.floor(day.contributionCount)),
          level: levelOf(Math.max(0, Math.floor(day.contributionCount)))
        }))
      if (days.length === 0) throw new Error('贡献数据为空')

      cache = { at: Date.now(), payload: buildStats(days) }
    } catch {
      // GitHub 暂时不可用时保留旧值；首次失败返回空数据，不让首页挂掉。
    }
  }

  return cache?.payload ?? buildEmptyYear()
})
