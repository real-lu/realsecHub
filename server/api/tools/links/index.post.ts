import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { createLink, urlExists, type LinkInput } from '../../../tools/links/db'

/** 薄接口层：新增收藏（字段以表单为准；analyze 端点负责 AI 预填）。 */
export default defineEventHandler(async (event) => {
  const body = await readBody<Record<string, unknown>>(event)

  const url = typeof body?.url === 'string' ? body.url.trim() : ''
  if (!/^https?:\/\/\S+$/.test(url)) {
    throw createError({ statusCode: 400, statusMessage: '请填写合法的网址（http/https 开头）' })
  }
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name) {
    throw createError({ statusCode: 400, statusMessage: '名称不能为空' })
  }
  if (urlExists(url)) {
    throw createError({ statusCode: 409, statusMessage: '这个网址已经在收藏里了' })
  }

  const input: LinkInput = {
    name,
    url,
    description: typeof body?.description === 'string' ? body.description : '',
    tags: Array.isArray(body?.tags) ? (body.tags as unknown[]).filter((t): t is string => typeof t === 'string') : [],
    favicon: typeof body?.favicon === 'string' ? body.favicon : '',
    pinned: body?.pinned === true,
    group: typeof body?.group === 'string' ? body.group.trim().slice(0, 20) : ''
  }
  return { link: createLink(input) }
})
