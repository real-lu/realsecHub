import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { restoreTask } from '../../../../../tools/daily-plan/db'

/** 薄接口层：把顺延走的任务挪回今天末尾。 */
export default defineEventHandler((event) => {
  const id = toId(getRouterParam(event, 'id'))
  return { task: restoreTask(id) }
})

function toId(raw: unknown): number {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  return id
}
