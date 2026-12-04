import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { updateTask } from '../../../../tools/daily-plan/db'

/** 薄接口层：白名单更新任务（勾选/编辑/改日期/顺延标记）。 */
export default defineEventHandler(async (event) => {
  const id = toId(getRouterParam(event, 'id'))
  const body = await readBody<Record<string, unknown>>(event)

  const patch: Parameters<typeof updateTask>[1] = {}
  if (typeof body?.name === 'string') patch.name = body.name
  if ('timeSlot' in (body ?? {})) patch.timeSlot = optStr(body.timeSlot)
  if ('priority' in (body ?? {})) patch.priority = optStr(body.priority)
  if ('category' in (body ?? {})) patch.category = optStr(body.category)
  if (typeof body?.done === 'boolean') patch.done = body.done
  if (typeof body?.postponed === 'boolean') patch.postponed = body.postponed
  if (typeof body?.date === 'string') patch.date = body.date

  return { task: updateTask(id, patch) }
})

function toId(raw: unknown): number {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  return id
}

function optStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null
}
