// 按 slug 删除收录文档（只影响 docs_imports 表，content/ 静态文档不受影响）
import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { deleteDocBySlug } from '../../tools/docs-import/db'

export default defineEventHandler((event) => {
  const slug = getRouterParam(event, 'slug') || ''
  if (!slug) {
    throw createError({ statusCode: 400, statusMessage: '缺少文档标识' })
  }
  if (!deleteDocBySlug(slug)) {
    throw createError({ statusCode: 404, statusMessage: '收录文档不存在' })
  }
  return { ok: true }
})
