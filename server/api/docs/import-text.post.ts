// 粘贴文本收录（流式）：跳过抓取，直接语言检测 → 翻译 → 落库
import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { importFromText } from '../../tools/docs-import/extract'
import { finishImport, ndjsonStream } from '../../tools/docs-import/stream'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ content?: unknown; title?: unknown; translate?: unknown }>(event)
  const content = typeof body?.content === 'string' ? body.content : ''
  const title = typeof body?.title === 'string' ? body.title : ''
  const translate = body?.translate === true
  if (!content.trim()) {
    throw createError({ statusCode: 400, statusMessage: '内容不能为空' })
  }
  if (content.length > 500_000) {
    throw createError({ statusCode: 400, statusMessage: '内容超过 50 万字符上限，请分篇收录' })
  }

  const t0 = Date.now()
  return ndjsonStream(event, async (send, clientGone) => {
    const result = await importFromText(content, title, translate, '粘贴收录', send)
    finishImport(send, result, `paste:${result.slug}:${t0}`, t0, clientGone)
  })
})
