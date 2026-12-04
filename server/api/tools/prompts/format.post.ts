import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { llmChat } from '../../../lib/llm'

/**
 * 薄接口层：AI 格式整理（无状态转换，不落库）。
 * 正文进 → 结构化 Markdown 出；语义一字不动，落库/采用由调用方决定。
 */

const MAX_INPUT = 20_000

export default defineEventHandler(async (event) => {
  const body = await readBody<{ content?: unknown }>(event)
  const content = typeof body?.content === 'string' ? body.content : ''
  if (!content.trim()) {
    throw createError({ statusCode: 400, statusMessage: '正文不能为空' })
  }
  if (content.length > MAX_INPUT) {
    throw createError({ statusCode: 400, statusMessage: `正文过长（${content.length} 字符），整理上限 ${MAX_INPUT}` })
  }

  let raw: string
  try {
    raw = await llmChat(
      [
        {
          role: 'system',
          content:
            '你是提示词格式整理助手。把用户给的提示词整理成结构清晰的 Markdown：' +
            '适当使用标题、列表、分段、加粗来组织层次，让指令、约束、示例、输出要求一目了然。\n' +
            '铁律：\n' +
            '1. 语义一字不动 —— 不增、不删、不改写、不翻译、不润色任何句子，禁止补充示例或要求；\n' +
            '2. {{变量}} 占位符、代码块、URL、英文术语一律原样保留；\n' +
            '3. 只调整排版结构（换行、缩进、层级、标点结构化），不动内容本身。\n' +
            '直接输出整理后的 Markdown 正文，不要任何解释、不要代码围栏包裹整体。'
        },
        { role: 'user', content }
      ],
      { temperature: 0.2 }
    )
  } catch (e) {
    throw createError({
      statusCode: 502,
      statusMessage: `AI 整理失败：${e instanceof Error ? e.message.slice(0, 80) : '未知错误'}`
    })
  }

  const formatted = stripFence(raw)
  if (!formatted.trim()) {
    throw createError({ statusCode: 502, statusMessage: 'AI 返回了空内容，请重试' })
  }
  return { formatted }
})

/** 剥掉模型可能加的整体 markdown 围栏（```markdown ... ```）。 */
function stripFence(raw: string): string {
  const t = raw.trim()
  const m = t.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n?```$/)
  return (m ? m[1] : t).trim()
}
