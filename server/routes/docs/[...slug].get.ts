// 旧 /docs/** 已并入 /blog（文档区下线），按原 slug 302 过去
import { defineEventHandler, getRouterParam, sendRedirect } from 'h3'
export default defineEventHandler((event) => {
  const slug = getRouterParam(event, 'slug') || ''
  // 只放行单段安全字符（收录 slug 由 makeSlug 生成，必然满足），其余一律去列表页
  const safe = /^[\w-]+$/.test(slug) ? slug : ''
  return sendRedirect(event, safe ? `/blog/${safe}` : '/blog', 302)
})
