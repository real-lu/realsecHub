import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { assertDateStr, listTasks, reorderTasks } from '../../../../tools/daily-plan/db'

/** 薄接口层：拖拽排序，ids 数组顺序即新顺序。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ date?: unknown; ids?: unknown }>(event)
  const date = assertDateStr(body?.date)

  if (!Array.isArray(body?.ids) || body.ids.some((v) => !Number.isInteger(Number(v)))) {
    throw createError({ statusCode: 400, statusMessage: 'ids 应为整数数组' })
  }
  reorderTasks(date, (body.ids as unknown[]).map(Number))
  return { tasks: listTasks(date) }
})
