import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { createGroup, listGroups, listTagGroupOverrides, maxGroupOrderSeq, upsertGroupOrder } from '../../../../tools/links/db'
import { linkCategories } from '#shared/link-categories'

/**
 * 薄接口层：显式创建自定义分组（空组，之后通过标签归组往里放标签）。
 * 组名全局唯一：不得与内置组、「其他」、已有自定义组、覆盖里的组名重复。
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ name?: unknown }>(event)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 20) {
    throw createError({ statusCode: 400, statusMessage: '分组名不合法（1~20 字）' })
  }
  if (name === '其他' || linkCategories.some((c) => c.name === name)) {
    throw createError({ statusCode: 400, statusMessage: '与内置分组重名' })
  }
  const taken = new Set([...listGroups().map((g) => g.name), ...listTagGroupOverrides().map((m) => m.groupName)])
  if (taken.has(name)) {
    throw createError({ statusCode: 400, statusMessage: '分组已存在' })
  }

  createGroup(name)
  upsertGroupOrder(name, maxGroupOrderSeq() + 1)
  return { ok: true, name }
})
