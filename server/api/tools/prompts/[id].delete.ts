import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { deletePrompt } from '../../../tools/prompts/db'

/** 薄接口层：删除提示词。 */
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  deletePrompt(id)
  return { ok: true }
})
