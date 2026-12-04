/** 薄接口层：灵感状态流转（open ↔ done）。 */
import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { updateIdeaStatus } from '../../../../tools/daily-plan/db'

export default defineEventHandler(async (event) => {
  const id = toId(getRouterParam(event, 'id'))
  const body = await readBody<{ status?: unknown }>(event)
  if (body?.status !== 'open' && body?.status !== 'done') {
    throw createError({ statusCode: 400, statusMessage: 'status 只能是 open 或 done' })
  }
  return { idea: updateIdeaStatus(id, body.status) }
})

function toId(raw: unknown): number {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  return id
}
