import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { updateGroup } from '../../../../tools/prompts/db'

/** 薄接口层：编辑集信息（名称/描述/标签）。 */
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }
  const body = await readBody<Record<string, unknown>>(event)
  const patch: { name?: string; description?: string; tags?: string[] } = {}
  if (typeof body?.name === 'string' && body.name.trim()) patch.name = body.name
  if (typeof body?.description === 'string') patch.description = body.description
  if (Array.isArray(body?.tags)) patch.tags = (body.tags as unknown[]).filter((t): t is string => typeof t === 'string')

  const group = updateGroup(id, patch)
  if (!group) {
    throw createError({ statusCode: 404, statusMessage: '集不存在' })
  }
  return { group }
})
