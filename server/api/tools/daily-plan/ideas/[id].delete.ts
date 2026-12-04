/** 薄接口层：删除灵感。 */
import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { deleteIdea } from '../../../../tools/daily-plan/db'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  deleteIdea(id)
  return { ok: true }
})
