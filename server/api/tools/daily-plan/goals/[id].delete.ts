import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { deleteGoal } from '../../../../tools/daily-plan/db'

/** 薄接口层：删目标（子任务级联删除）。 */
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  deleteGoal(id)
  return { ok: true }
})
