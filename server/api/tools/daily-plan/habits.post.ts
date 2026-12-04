/** 薄接口层：新增习惯。 */
import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { createHabit } from '../../../tools/daily-plan/db'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ name?: unknown }>(event)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name) throw createError({ statusCode: 400, statusMessage: 'name 不能为空' })
  return { habit: createHabit(name.slice(0, 100)) }
})
