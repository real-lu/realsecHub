/** 登出：清除登录状态。 */
import { clearUserSession } from '#imports'
import { defineEventHandler } from 'h3'
export default defineEventHandler(async (event) => {
  await clearUserSession(event)
  return { ok: true }
})
