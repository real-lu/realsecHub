/** 薄接口层：打卡 / 取消打卡切换。不传 date 打今天（默认），传 date 补卡或撤销历史误打。 */
import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { assertDateStr, toggleHabitOn, toggleHabitToday } from '../../../../../tools/daily-plan/db'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  const body = await readBody<{ date?: unknown }>(event).catch(() => null)
  if (body?.date == null) return { habit: toggleHabitToday(id) }
  return { habit: toggleHabitOn(id, assertDateStr(body.date)) }
})
