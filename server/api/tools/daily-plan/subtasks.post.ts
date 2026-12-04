import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { addSubtask } from '../../../tools/daily-plan/db'

/** 薄接口层：给目标加子任务。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<Record<string, unknown>>(event)
  const goalId = Number(body?.goalId)
  if (!Number.isInteger(goalId) || goalId <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'goalId 不合法' })
  }
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name) throw createError({ statusCode: 400, statusMessage: 'name 不能为空' })

  return { subtask: addSubtask(goalId, name.slice(0, 200)) }
})
