import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { assertDateStr, createTasks, type TaskInput } from '../../../tools/daily-plan/db'

/** 薄接口层：批量建任务（AI 生成结果 / 手动单条都走这里）。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ date?: unknown; tasks?: unknown }>(event)
  const date = assertDateStr(body?.date)

  if (!Array.isArray(body?.tasks) || body.tasks.length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'tasks 不能为空数组' })
  }
  const tasks: TaskInput[] = body.tasks.map((t) => {
    const name = typeof (t as TaskInput)?.name === 'string' ? (t as TaskInput).name.trim() : ''
    if (!name) throw createError({ statusCode: 400, statusMessage: 'tasks 里每项都要有非空 name' })
    return {
      name: name.slice(0, 200),
      timeSlot: strOrNull((t as TaskInput).timeSlot),
      priority: strOrNull((t as TaskInput).priority),
      category: strOrNull((t as TaskInput).category)
    }
  })

  return { tasks: createTasks(date, tasks) }
})

function strOrNull(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, 50) : undefined
}
