import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { deleteLink } from '../../../tools/links/db'

/** 薄接口层：删除收藏。 */
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  deleteLink(id)
  return { ok: true }
})
