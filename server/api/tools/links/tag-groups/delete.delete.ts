import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { clearLinksGroup, deleteGroupOverrides, deleteGroupOrderRow, deleteGroupRow, hideGroup, listGroups } from '../../../../tools/links/db'
import { linkCategories } from '#shared/link-categories'

/**
 * 薄接口层：
 * - 自定义分组：真删除（组内标签恢复默认归属）
 * - 内置分组（「其他」除外）：隐藏 —— 组内标签落入「其他」，可随时恢复
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ groupName?: unknown }>(event)
  const groupName = typeof body?.groupName === 'string' ? body.groupName.trim() : ''
  if (!groupName || groupName.length > 20) {
    throw createError({ statusCode: 400, statusMessage: '分组名不合法' })
  }
  if (groupName === '其他') {
    throw createError({ statusCode: 400, statusMessage: '「其他」是兜底分组，不可删除' })
  }

  if (linkCategories.some((c) => c.name === groupName)) {
    if (listGroups().some((g) => g.name === groupName && g.hidden)) {
      throw createError({ statusCode: 400, statusMessage: '分组已处于隐藏状态' })
    }
    hideGroup(groupName)
    deleteGroupOrderRow(groupName)
    clearLinksGroup(groupName)
    return { ok: true, hidden: true }
  }

  const existsAsCustom = listGroups().some((g) => g.name === groupName && !g.hidden)
  const n = deleteGroupOverrides(groupName)
  deleteGroupRow(groupName)
  deleteGroupOrderRow(groupName)
  clearLinksGroup(groupName)
  if (n === 0 && !existsAsCustom) {
    throw createError({ statusCode: 404, statusMessage: '分组不存在' })
  }
  return { ok: true, hidden: false, removed: n }
})
