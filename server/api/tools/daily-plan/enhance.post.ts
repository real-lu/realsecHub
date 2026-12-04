import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { assertDateStr, listTasks, updateTask } from '../../../tools/daily-plan/db'
import { enhancePlanAi } from '../../../tools/daily-plan/parse'

/** 薄接口层：AI 整理——为当日任务补时间段/轻重/分类（显式点击触发，只覆盖 AI 给出的字段）。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ date?: unknown }>(event)
  const date = assertDateStr(body?.date)
  const tasks = listTasks(date)
  if (!tasks.length) {
    throw createError({ statusCode: 400, statusMessage: '当天还没有任务，先生成或添加几条' })
  }
  const enhanced = await enhancePlanAi(tasks.map((t) => ({ id: t.id, name: t.name })))
  const byId = new Map(enhanced.map((e) => [e.id, e]))
  for (const t of tasks) {
    const e = byId.get(t.id)
    if (!e) continue
    // AI 省略的字段不进 patch：保留原值，不清掉用户手填的内容
    const patch: { timeSlot?: string; priority?: 'high' | 'medium' | 'low'; category?: 'work' | 'study' | 'life' } = {}
    if (e.timeSlot !== undefined) patch.timeSlot = e.timeSlot
    if (e.priority !== undefined) patch.priority = e.priority
    if (e.category !== undefined) patch.category = e.category
    if (Object.keys(patch).length) updateTask(t.id, patch)
  }
  return { tasks: listTasks(date) }
})
