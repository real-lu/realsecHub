import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { updateSubtask } from '../../../../tools/daily-plan/db'

/** 薄接口层：勾选/改名子任务。 */
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  const body = await readBody<Record<string, unknown>>(event)

  const patch: Parameters<typeof updateSubtask>[1] = {}
  if (typeof body?.name === 'string') patch.name = body.name
  if (typeof body?.done === 'boolean') patch.done = body.done

  return { subtask: updateSubtask(id, patch) }
})
