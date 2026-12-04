/**
 * 接口门卫：/api/** 默认必须登录，只有公开清单里的放行。
 * 没有登录状态一律 401（含以后新增但未列入清单的接口）。
 */
import { createError, defineEventHandler, getMethod, getRequestURL, getUserSession, setResponseHeader } from '#imports'
import { isPublicApi } from '../utils/auth'
export default defineEventHandler(async (event) => {
  const pathname = getRequestURL(event).pathname
  if (!pathname.startsWith('/api/')) return
  if (isPublicApi(getMethod(event), pathname)) return
  const session = await getUserSession(event)
  if (!session.user) {
    throw createError({ statusCode: 401, statusMessage: '请先登录', message: '请先登录' })
  }
  // 登录态下的接口数据一律不让浏览器/中间层缓存
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
})
