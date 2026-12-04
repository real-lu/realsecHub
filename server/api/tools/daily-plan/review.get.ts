import { defineEventHandler, getQuery } from 'h3'
import { assertDateStr, getReview } from '../../../tools/daily-plan/db'

/** 薄接口层：取某日复盘（没有记录时返回空对象，前端直接可绑）。 */
export default defineEventHandler((event) => {
  const date = assertDateStr(getQuery(event).date)
  return { review: getReview(date) }
})
