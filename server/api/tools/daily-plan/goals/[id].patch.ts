import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { updateGoal } from '../../../../tools/daily-plan/db'

/** 薄接口层：改目标标题/截止日期。 */
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  const body = await readBody<Record<string, unknown>>(event)

  const patch: Parameters<typeof updateGoal>[1] = {}
  if (typeof body?.title === 'string') patch.title = body.title
  if ('deadline' in (body ?? {})) {
    patch.deadline =
      typeof body.deadline === 'string' && body.deadline.trim() ? body.deadline.trim() : null
  }

  return { goal: updateGoal(id, patch) }
})
