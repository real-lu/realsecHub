import { createError } from '#imports'
import { defineEventHandler, getQuery } from 'h3'
import { clearHistory } from '../../../tools/chef/agent'

/**
 * 薄接口层：清空会话（删 LangGraph 检查点）。
 */
export default defineEventHandler(async (event) => {
  const threadId = String(getQuery(event).thread_id ?? '').trim()
  if (!threadId) {
    throw createError({ statusCode: 400, statusMessage: 'thread_id 不能为空' })
  }
  await clearHistory(threadId)
  return { ok: true }
})
