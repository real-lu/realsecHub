import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { createGroup } from '../../../../tools/prompts/db'

/** 薄接口层：新建提示词集。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<Record<string, unknown>>(event)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name) {
    throw createError({ statusCode: 400, statusMessage: '集名称不能为空' })
  }
  return {
    group: createGroup(
      name,
      typeof body?.description === 'string' ? body.description : '',
      Array.isArray(body?.tags) ? (body.tags as unknown[]).filter((t): t is string => typeof t === 'string') : []
    )
  }
})
