// 灵感润色：LLM 逐行改写为清晰简洁的一条条灵感（保持行数），结果回填输入框由用户确认
import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { llmChat } from '../../../../lib/llm'

const MAX_LINES = 20

export default defineEventHandler(async (event) => {
  const body = await readBody<{ text?: unknown }>(event)
  const text = typeof body?.text === 'string' ? body.text : ''
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (!lines.length) {
    throw createError({ statusCode: 400, statusMessage: '先写点内容再优化' })
  }
  if (lines.length > MAX_LINES) {
    throw createError({ statusCode: 400, statusMessage: `一次最多优化 ${MAX_LINES} 条` })
  }

  const raw = await llmChat(
    [
      {
        role: 'system',
        content:
          '你是灵感速记润色助手。把用户的每条灵感逐行改写为简洁、清晰、可执行的一句话，' +
          '保留原意，不新增想法，修正口语与错别字。' +
          '只输出严格 JSON（不要 markdown 围栏、不要多余文字）：{"lines":["改写后的第1行","改写后的第2行"]}，' +
          `数组长度必须等于输入行数 ${lines.length}。`
      },
      {
        role: 'user',
        content: lines.map((l, i) => `${i + 1}. ${l}`).join('\n')
      }
    ],
    { temperature: 0.4 }
  )

  const match = raw.match(/\{[\s\S]*\}/)
  if (!match) {
    throw createError({ statusCode: 502, statusMessage: '模型返回格式异常，本次未改动内容' })
  }
  let out: unknown
  try {
    out = JSON.parse(match[0])?.lines
  } catch {
    throw createError({ statusCode: 502, statusMessage: '模型返回解析失败，本次未改动内容' })
  }
  if (
    !Array.isArray(out) ||
    out.length !== lines.length ||
    out.some((l) => typeof l !== 'string' || !l.trim())
  ) {
    throw createError({ statusCode: 502, statusMessage: '模型返回行数不一致，本次未改动内容' })
  }
  return { lines: (out as string[]).map((l) => l.trim().slice(0, 200)) }
})
