import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { createPrompt, isPromptKind, type PromptInput } from '../../../tools/prompts/db'

/** 薄接口层：新增卡片（originalContent 在录入时就采用整理版的情况下留存原文）。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<Record<string, unknown>>(event)

  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  if (!title) {
    throw createError({ statusCode: 400, statusMessage: '标题不能为空' })
  }
  const content = typeof body?.content === 'string' ? body.content : ''
  if (!content.trim()) {
    throw createError({ statusCode: 400, statusMessage: '正文不能为空' })
  }

  const input: PromptInput = {
    title,
    content,
    originalContent: typeof body?.originalContent === 'string' ? body.originalContent : '',
    description: typeof body?.description === 'string' ? body.description : '',
    tags: Array.isArray(body?.tags) ? (body.tags as unknown[]).filter((t): t is string => typeof t === 'string') : [],
    pinned: body?.pinned === true,
    kind: isPromptKind(body?.kind) ? body.kind : 'prompt',
    groupId: typeof body?.groupId === 'number' && Number.isInteger(body.groupId) ? body.groupId : undefined
  }
  return { prompt: createPrompt(input) }
})
