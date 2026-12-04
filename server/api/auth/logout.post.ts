/** 登出：清除登录状态。 */
export default defineEventHandler(async (event) => {
  await clearUserSession(event)
  return { ok: true }
})
