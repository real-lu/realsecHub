import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { fetch as undiciFetch, ProxyAgent } from 'undici'
import { llmChat } from '../../../lib/llm'
import { allTags, listTagGroupOverrides } from '../../../tools/links/db'
import { assertPublicUrl, readTextCapped, safeDirectAgent } from '../../../utils/safe-url'
import { allCategoryTags } from '#shared/link-categories'

/**
 * 薄接口层：AI 分析网址（只分析不落库）。
 * 流程：抓页面 → 解析 title/favicon/正文 → llmChat 生成名称/描述/标签建议。
 * 任一步失败都温和降级，字段留给用户手填。
 */

const FETCH_TIMEOUT = 8000

// 页面抓取代理（FETCH_PROXY 配置时生效；未配置直连，群晖等无代理环境零影响）。
// 只挂本次 fetch 的 dispatcher，不影响调 LLM API 的流量。
const fetchDispatcher = process.env.FETCH_PROXY ? new ProxyAgent(process.env.FETCH_PROXY) : undefined

interface AnalyzeResult {
  name: string
  description: string
  tags: string[]
  favicon: string
  aiOk: boolean
  message: string
}

export default defineEventHandler(async (event) => {
  const body = await readBody<{ url?: unknown }>(event)
  const url = typeof body?.url === 'string' ? body.url.trim() : ''
  if (!/^https?:\/\/\S+$/.test(url)) {
    throw createError({ statusCode: 400, statusMessage: '请填写合法的网址（http/https 开头）' })
  }
  // 只代抓公网地址，防止被拿去探服务器内网
  await assertPublicUrl(url)

  // --- 1. 抓页面（失败则整体降级为 host 兜底） ---
  let html = ''
  try {
    const res = await undiciFetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT),
      redirect: 'follow',
      dispatcher: fetchDispatcher ?? safeDirectAgent
    })
    if (res.ok) html = await readTextCapped(res, 200_000)
  } catch {
    // 网络失败：继续，用 host 兜底
  }

  const { origin, host } = new URL(url)
  const pageTitle = extractTitle(html) || decodeURIComponent(host)
  const favicon = extractFavicon(html, origin)

  const result: AnalyzeResult = {
    name: cleanTitle(pageTitle),
    description: '',
    tags: [],
    favicon,
    aiOk: false,
    message: ''
  }

  // --- 2. AI 分析（正文太薄或接口失败则降级：只回填名称/图标） ---
  const text = extractText(html).slice(0, 3000)
  if (text.length < 50) {
    // 无正文模式：登录墙/纯 JS 页面抓不到正文，仅凭 URL 与标题让 AI 推断（推断不了就留空，禁止编造）
    try {
      const candidateTags = [...new Set([...allTags(), ...allCategoryTags(), ...listTagGroupOverrides().map((m) => m.tag)])].slice(0, 100)
      const raw = await llmChat(
        [
          {
            role: 'system',
            content:
              '你是网站信息整理助手。该页面正文缺失（登录墙或纯 JS 渲染页），请仅凭 URL 与网页标题推断站点信息，' +
              '输出严格的 JSON（不要 markdown 围栏、不要任何多余文字）：' +
              '{"name":"网站正式名称","description":"一句话中文描述","tags":["标签"]}。' +
              'description 格式仿「shadcn/ui 可视化主题编辑器，支持实时预览和代码生成」：是什么 + 核心能力，40 字以内。' +
              'tags 输出且仅输出 1 个：优先从候选标签列表中选择。' +
              '没有把握的字段一律留空（name 可留空、description 可留空、tags 可为 []），禁止编造。' +
              '注意：URL 的域名与路径往往已表达站点定位（如 oss.console.aliyun.com 是阿里云 OSS 控制台）。'
          },
          {
            role: 'user',
            content: `URL：${url}\n\n网页标题：${pageTitle}\n\n候选标签列表：${candidateTags.join('、')}`
          }
        ],
        { temperature: 0.3 }
      )
      const parsed = parseJson(raw)
      if (parsed?.name) result.name = cleanTitle(String(parsed.name))
      if (parsed?.description) result.description = String(parsed.description).trim().slice(0, 120)
      if (Array.isArray(parsed?.tags)) {
        result.tags = parsed.tags
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim().slice(0, 20))
          .filter(Boolean)
          .slice(0, 5)
      }
      result.aiOk = true
      result.message = '页面正文缺失（登录墙或纯 JS 页），已按 URL 推断站点信息，可手动调整'
    } catch {
      result.message = '页面正文太少，AI 分析跳过，名称取自页面标题，可手动补充'
    }
    return result
  }

  try {
    // 候选池 = 库内标签 ∪ 分类配置预埋标签 ∪ 自定义归组标签（用户归过的组，AI 学会用）
    const customTagPool = listTagGroupOverrides().map((m) => m.tag)
    const candidateTags = [...new Set([...allTags(), ...allCategoryTags(), ...customTagPool])].slice(0, 100)
    const raw = await llmChat(
      [
        {
          role: 'system',
          content:
            '你是网站信息整理助手。根据网页标题与正文，输出严格的 JSON（不要 markdown 围栏、不要任何多余文字）：' +
            '{"name":"网站正式名称","description":"一句话中文描述","tags":["标签"]}。' +
            'description 格式仿「shadcn/ui 可视化主题编辑器，支持实时预览和代码生成」：是什么 + 核心能力，40 字以内。' +
            'tags 输出且仅输出 1 个：选最能代表该站点核心定位的一个标签；' +
            '优先从候选标签列表中选择；不选「专业/库/工具/资源」这类挂哪都成立的泛化词；' +
            'name 取站点正式名称（比 title 更干净，去掉后缀修饰）。'
        },
        {
          role: 'user',
          content: `网页标题：${pageTitle}\n\n正文摘录：\n${text}\n\n候选标签列表：${candidateTags.join('、')}`
        }
      ],
      // 不传 maxTokens：glm-4.5v / qwen3 都有 thinking（reasoning 字段），限了会把最终 JSON 挤掉
      { temperature: 0.3 }
    )
    const parsed = parseJson(raw)
    if (parsed?.name) result.name = cleanTitle(String(parsed.name))
    if (parsed?.description) result.description = String(parsed.description).trim().slice(0, 120)
    if (Array.isArray(parsed?.tags)) {
      result.tags = parsed.tags
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim().slice(0, 20))
        .filter(Boolean)
        .slice(0, 5)
    }
    result.aiOk = true
  } catch (e) {
    result.message = `AI 分析失败（${e instanceof Error ? e.message.slice(0, 80) : '未知错误'}），已回填页面标题，可手动补充或重试`
  }

  return result
})

// --- 工具函数 ---

function extractTitle(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return m ? m[1].trim() : ''
}

function cleanTitle(t: string): string {
  return t.replace(/\s+/g, ' ').replace(/^[-–—|\s]+|[-–—|\s]+$/g, '').slice(0, 60) || t
}

/** link rel~=icon 的 href 绝对化；没有则 origin/favicon.ico 兜底。 */
function extractFavicon(html: string, origin: string): string {
  const m = html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/gi) || html.match(/<link[^>]+href=["'][^"']*icon[^"']*["'][^>]*>/gi)
  if (m) {
    for (const tag of m) {
      const href = tag.match(/href=["']([^"']+)["']/i)?.[1]
      if (href) {
        try {
          return new URL(href, origin).href
        } catch {
          // 非法 href 继续尝试
        }
      }
    }
  }
  return `${origin}/favicon.ico`
}

/** 剥掉 script/style/标签，压平空白，取正文纯文本。 */
function extractText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 剥 markdown 围栏后解析 JSON；失败返回 null。 */
function parseJson(raw: string): Record<string, unknown> | null {
  const text = raw.replace(/```(?:json)?/gi, '').trim()
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
}
