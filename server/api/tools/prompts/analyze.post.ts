import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { llmChat } from '../../../lib/llm'
import { allPromptTags, isPromptKind, type PromptKind } from '../../../tools/prompts/db'

/**
 * 薄接口层：AI 分析卡片正文（只分析不落库）。
 * 返回标题/描述/标签建议填表；标签优先复用库内已有，禁止编造。
 * 按卡片类型换称呼与示例（提示词 / 方法 / 灵感），整理规则三者一致。
 */

const MAX_INPUT = 5000

interface AnalyzeResult {
  title: string
  description: string
  tags: string[]
}

/** 各类型的称呼、标题示例与描述示例（公共规则见 COMMON_RULES）。 */
const KIND_RULES: Record<PromptKind, { role: string; noun: string; titleExample: string; descExample: string }> = {
  prompt: {
    role: '提示词信息整理助手',
    noun: '提示词正文',
    titleExample: '概括该提示词的用途，20 字以内，如「代码评审助手」「中文写作润色」',
    descExample: '审查代码找 bug，按严重程度输出改进建议'
  },
  method: {
    role: '经验方法整理助手',
    noun: '方法正文',
    titleExample: '概括这套经验或流程的名字，20 字以内，如「线上排障四步法」「周报写法」',
    descExample: '按现象、假设、验证、复盘四步排查线上问题'
  },
  idea: {
    role: '灵感整理助手',
    noun: '灵感正文',
    titleExample: '概括这个点子，20 字以内，如「周报自动生成」',
    descExample: '把每周的待办与复盘自动汇总成周报初稿'
  }
}

export default defineEventHandler(async (event) => {
  const body = await readBody<{ content?: unknown; kind?: unknown }>(event)
  const content = typeof body?.content === 'string' ? body.content : ''
  if (!content.trim()) {
    throw createError({ statusCode: 400, statusMessage: '正文不能为空' })
  }
  const kind: PromptKind = isPromptKind(body?.kind) ? body.kind : 'prompt'
  const rule = KIND_RULES[kind]

  const candidateTags = allPromptTags().slice(0, 100)
  try {
    const raw = await llmChat(
      [
        {
          role: 'system',
          content:
            `你是${rule.role}。根据${rule.noun}，输出严格的 JSON（不要 markdown 围栏、不要任何多余文字）：` +
            '{"title":"标题","description":"一句话描述","tags":["标签"]}。\n' +
            `title：${rule.titleExample}。\n` +
            `description 格式仿「${rule.descExample}」：是什么 + 核心用途，40 字以内。\n` +
            'tags 输出 1-3 个：优先从候选标签列表中选；不选「工具/助手/实用」这类挂哪都成立的泛化词。\n' +
            '没有把握的字段一律留空（title 可留空、description 可留空、tags 可为 []），禁止编造。'
        },
        {
          role: 'user',
          content: `${rule.noun}：\n${content.slice(0, MAX_INPUT)}\n\n候选标签列表：${candidateTags.join('、')}`
        }
      ],
      { temperature: 0.3 }
    )
    const parsed = parseJson(raw)
    const result: AnalyzeResult = {
      title: typeof parsed?.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 40) : '',
      description:
        typeof parsed?.description === 'string' && parsed.description.trim()
          ? parsed.description.trim().slice(0, 80)
          : '',
      tags: Array.isArray(parsed?.tags)
        ? (parsed.tags as unknown[])
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim().slice(0, 20))
            .filter(Boolean)
            .slice(0, 3)
        : []
    }
    return result
  } catch (e) {
    throw createError({
      statusCode: 502,
      statusMessage: `AI 分析失败：${e instanceof Error ? e.message.slice(0, 80) : '未知错误'}`
    })
  }
})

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
