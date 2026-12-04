import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { categoryOf } from '#shared/link-categories'
import { deleteTagGroupOverride, setTagGroupOverride } from '../../../tools/links/db'

/**
 * 薄接口层：设置 / 清除标签的自定义分组。
 * body { tag, groupName } —— groupName 非空为设置（UPSERT，可为配置外新组名），空为清除覆盖恢复默认。
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ tag?: unknown; groupName?: unknown }>(event)
  const tag = typeof body?.tag === 'string' ? body.tag.trim() : ''
  if (!tag || tag.length > 30) {
    throw createError({ statusCode: 400, statusMessage: '标签名不合法' })
  }

  const groupName = typeof body?.groupName === 'string' ? body.groupName.trim() : ''
  if (groupName && groupName.length > 20) {
    throw createError({ statusCode: 400, statusMessage: '分组名最长 20 字' })
  }

  if (groupName) {
    // 与配置默认一致时不留覆盖，覆盖表只存真正偏离项
    if (categoryOf(tag)?.name === groupName) deleteTagGroupOverride(tag)
    else setTagGroupOverride(tag, groupName)
  } else {
    deleteTagGroupOverride(tag)
  }
  return { ok: true, tag, groupName: groupName || null }
})
