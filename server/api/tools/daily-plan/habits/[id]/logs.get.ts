/** 薄接口层：某习惯的全部打卡日期（升序），供月历弹窗渲染。 */
import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { getHabitLogDates } from '../../../../../tools/daily-plan/db'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  return { dates: getHabitLogDates(id) }
})
