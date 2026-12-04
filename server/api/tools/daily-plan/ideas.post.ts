/** 薄接口层：新增一条灵感。 */
import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { createIdea } from '../../../tools/daily-plan/db'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ content?: unknown }>(event)
  const content = typeof body?.content === 'string' ? body.content.trim() : ''
  if (!content) throw createError({ statusCode: 400, statusMessage: 'content 不能为空' })
  return { idea: createIdea(content.slice(0, 500)) }
})
