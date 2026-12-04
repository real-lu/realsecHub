import { defineEventHandler, getQuery } from 'h3'
import { assertDateStr, listTasks } from '../../../tools/daily-plan/db'

/** 薄接口层：按日期取任务列表。 */
export default defineEventHandler((event) => {
  const date = assertDateStr(getQuery(event).date)
  return { tasks: listTasks(date) }
})
