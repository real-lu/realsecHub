import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { parsePlanLocal } from '../../../tools/daily-plan/parse'

/** 薄接口层：按行拆分零散待办（纯本地，不调模型）。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ rawText?: unknown }>(event)
  const rawText = typeof body?.rawText === 'string' ? body.rawText.trim() : ''
  if (!rawText) {
    throw createError({ statusCode: 400, statusMessage: 'rawText 不能为空' })
  }
  return { tasks: parsePlanLocal(rawText) }
})
