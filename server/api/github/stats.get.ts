// GitHub 公开资料统计：汇总该用户所有公开仓库的 Star 总数，带 10 分钟服务端缓存
import { defineEventHandler } from 'h3'

interface GitHubRepo {
  stargazers_count: number
}

interface GitHubStats {
  stars: number
}

const GITHUB_USER = 'real-lu'
const CACHE_TTL = 10 * 60 * 1000
const MAX_PAGES = 20
let cache: { at: number; payload: GitHubStats } | null = null

/** 拉取并汇总 GitHub 用户公开仓库 Star，失败时用上一次成功结果兜底。 */
export default defineEventHandler(async (): Promise<GitHubStats> => {
  if (cache && Date.now() - cache.at < CACHE_TTL) return cache.payload

  try {
    let stars = 0
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const repos = await $fetch<GitHubRepo[]>(
        `https://api.github.com/users/${GITHUB_USER}/repos`,
        { query: { per_page: 100, page }, timeout: 5000 }
      )
      stars += repos.reduce((sum, repo) => sum + (repo.stargazers_count ?? 0), 0)
      if (repos.length < 100) break
    }

    cache = { at: Date.now(), payload: { stars } }
  } catch {
    // GitHub 暂时不可用时保留旧值；首次失败返回 0，不让首页挂掉。
  }

  return cache?.payload ?? { stars: 0 }
})
