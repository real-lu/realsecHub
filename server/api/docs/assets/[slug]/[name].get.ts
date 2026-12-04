// 收录文档图片：从 SQLite BLOB 读出 PNG 返回（图片内容不变，缓存一年）
import { createError } from '#imports'
import { defineEventHandler, getRouterParam, setResponseHeader } from 'h3'
import { getAsset } from '../../../../tools/docs-import/db'

export default defineEventHandler((event) => {
  const slug = getRouterParam(event, 'slug') || ''
  const name = getRouterParam(event, 'name') || ''
  if (!/^[\w.-]+$/.test(slug) || !/^[\w.-]+$/.test(name)) {
    throw createError({ statusCode: 400, statusMessage: '参数不合法' })
  }
  const asset = getAsset(slug, name)
  if (!asset) {
    throw createError({ statusCode: 404, statusMessage: '图片不存在' })
  }
  setResponseHeader(event, 'content-type', asset.mime)
  setResponseHeader(event, 'cache-control', 'public, max-age=31536000, immutable')
  return asset.bytes
})
