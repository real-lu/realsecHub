import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { updateLink, type LinkPatch } from '../../../tools/links/db'

/** 薄接口层：编辑收藏。 */
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }

  const body = await readBody<Record<string, unknown>>(event)
  const patch: LinkPatch = {}

  if (typeof body?.name === 'string' && body.name.trim()) patch.name = body.name
  if (typeof body?.url === 'string' && /^https?:\/\/\S+$/.test(body.url.trim())) patch.url = body.url.trim()
  if (typeof body?.description === 'string') patch.description = body.description
  if (Array.isArray(body?.tags)) patch.tags = (body.tags as unknown[]).filter((t): t is string => typeof t === 'string')
  if (typeof body?.favicon === 'string') patch.favicon = body.favicon
  if (typeof body?.pinned === 'boolean') patch.pinned = body.pinned
  // group 传空串 = 清除显式分组回自动推断
  if (typeof body?.group === 'string') patch.group = body.group.trim().slice(0, 20)

  const link = updateLink(id, patch)
  if (!link) {
    throw createError({ statusCode: 404, statusMessage: '收藏不存在' })
  }
  return { link }
})
