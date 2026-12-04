/**
 * 登录：单用户密码校验。密码来自环境变量 NUXT_ADMIN_PASSWORD，未配置时拒绝所有登录。
 * 密码常量时间比较；爆破防护（每 IP 10 分钟 5 次）由 nuxt-security 的限流负责。
 */
import { createError, setUserSession, useRuntimeConfig } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { safeEqual } from '../../utils/auth'
export default defineEventHandler(async (event) => {
  const expected = useRuntimeConfig(event).adminPassword
  if (!expected) {
    throw createError({ statusCode: 503, statusMessage: '未配置管理密码', message: '未配置管理密码' })
  }

  const body = await readBody<{ password?: unknown }>(event)
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!safeEqual(password, expected)) {
    throw createError({ statusCode: 401, statusMessage: '密码不对，再试一次', message: '密码不对，再试一次' })
  }

  await setUserSession(event, { user: { name: 'Real' } })
  return { ok: true }
})
