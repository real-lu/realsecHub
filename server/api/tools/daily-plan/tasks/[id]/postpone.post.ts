import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { postponeTask } from '../../../../../tools/daily-plan/db'

/** 薄接口层：单条任务顺延（不传 to 默认次日）。 */
export default defineEventHandler(async (event) => {
  const id = toId(getRouterParam(event, 'id'))
  const body = await readBody<{ to?: unknown }>(event)
  const to = typeof body?.to === 'string' && body.to.trim() ? body.to.trim() : undefined
  return { task: postponeTask(id, to) }
})

function toId(raw: unknown): number {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  return id
}
