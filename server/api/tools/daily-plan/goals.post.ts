import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { createGoal } from '../../../tools/daily-plan/db'

/** 薄接口层：建目标（可带子任务名列表）。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<Record<string, unknown>>(event)
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  if (!title) throw createError({ statusCode: 400, statusMessage: 'title 不能为空' })
  const deadline =
    typeof body?.deadline === 'string' && body.deadline.trim() ? body.deadline.trim() : undefined

  const subtasks = Array.isArray(body?.subtasks)
    ? (body.subtasks as unknown[]).filter((s): s is string => typeof s === 'string')
    : undefined

  return {
    goal: createGoal({
      type: body?.type === 'month' ? 'month' : body?.type === 'week' ? 'week' : (() => {
        throw createError({ statusCode: 400, statusMessage: 'type 只能是 week 或 month' })
      })(),
      title: title.slice(0, 200),
      deadline,
      subtasks
    })
  }
})
