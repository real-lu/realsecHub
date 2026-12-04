/** 薄接口层：删除习惯（打卡记录级联删除）。 */
import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { deleteHabit } from '../../../../tools/daily-plan/db'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  deleteHabit(id)
  return { ok: true }
})
