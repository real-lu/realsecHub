import { defineEventHandler, readBody } from 'h3'
import { assertDateStr, upsertReview } from '../../../tools/daily-plan/db'

/** 薄接口层：保存复盘（UPSERT，可反复改）。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<Record<string, unknown>>(event)
  const date = assertDateStr(body?.date)
  const s = (v: unknown) => (typeof v === 'string' ? v.slice(0, 2000) : '')

  return {
    review: upsertReview(date, {
      qBest: s(body?.qBest),
      qUnfinished: s(body?.qUnfinished),
      qImprove: s(body?.qImprove)
    })
  }
})
