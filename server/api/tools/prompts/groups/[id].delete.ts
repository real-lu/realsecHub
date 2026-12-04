import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { deleteGroup } from '../../../../tools/prompts/db'

/** 薄接口层：删除集（集内子项自动解绑变回散提示词，内容不删）。 */
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  deleteGroup(id)
  return { ok: true }
})
