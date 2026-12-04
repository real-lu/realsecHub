/** 薄接口层：习惯改名（时间词随新名称重新解析，自动换分区换位置）。 */
import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { updateHabitName } from '../../../../tools/daily-plan/db'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  const body = await readBody<{ name?: unknown }>(event)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name) throw createError({ statusCode: 400, statusMessage: 'name 不能为空' })
  return { habit: updateHabitName(id, name.slice(0, 100)) }
})
