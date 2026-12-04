import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { deleteTask } from '../../../../tools/daily-plan/db'

/** 薄接口层：删任务。 */
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  deleteTask(id)
  return { ok: true }
})
