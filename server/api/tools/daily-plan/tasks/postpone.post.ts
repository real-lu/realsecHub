import { defineEventHandler, readBody } from 'h3'
import { assertDateStr, postponeUnfinished } from '../../../../tools/daily-plan/db'

/** 薄接口层：某日未完成任务整体顺延（不传 to 默认次日）。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ from?: unknown; to?: unknown }>(event)
  const from = assertDateStr(body?.from, 'from')
  const to = typeof body?.to === 'string' && body.to.trim() ? body.to.trim() : undefined
  return { moved: postponeUnfinished(from, to) }
})
