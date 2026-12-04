import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { allTags, deleteTagGroupOverride, listGroups, listTagGroupOverrides, renameGroupOrderRow, renameGroupOverride, renameGroupRow, renameLinksGroup, setTagGroupOverride } from '../../../../tools/links/db'
import { categoryOf, linkCategories } from '#shared/link-categories'

/**
 * 薄接口层：分组重命名。
 * - 自定义组（覆盖值 = oldName）：更新覆盖记录 + link_groups 行（空组也能改）
 * - 内置配置组：把该组下库中实际存在的标签批量写入覆盖 → 新组名成为自定义组
 * 新组名全局唯一（内置组、「其他」、已有自定义组、覆盖组名均不可撞）。
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ oldName?: unknown; newName?: unknown }>(event)
  const oldName = typeof body?.oldName === 'string' ? body.oldName.trim() : ''
  const newName = typeof body?.newName === 'string' ? body.newName.trim() : ''
  if (!oldName || oldName.length > 20 || !newName || newName.length > 20) {
    throw createError({ statusCode: 400, statusMessage: '分组名不合法（1~20 字）' })
  }
  if (oldName === newName) {
    throw createError({ statusCode: 400, statusMessage: '新分组名与原名相同' })
  }
  const isBuiltin = linkCategories.some((c) => c.name === oldName)
  const taken = new Set([
    '其他',
    ...linkCategories.map((c) => c.name),
    ...listGroups().map((g) => g.name),
    ...listTagGroupOverrides().map((m) => m.groupName)
  ])
  taken.delete(oldName)
  if (taken.has(newName)) {
    throw createError({ statusCode: 400, statusMessage: '新分组名与已有分组重名' })
  }
  if (listGroups().some((g) => g.name === oldName && g.hidden)) {
    throw createError({ statusCode: 400, statusMessage: '隐藏分组请先恢复再重命名' })
  }

  if (isBuiltin) {
    let renamed = 0
    for (const tag of allTags()) {
      if (categoryOf(tag)?.name === oldName) {
        setTagGroupOverride(tag, newName)
        renamed++
      }
    }
    if (renamed === 0) {
      throw createError({ statusCode: 404, statusMessage: '该分组下当前没有标签' })
    }
  } else {
    const n = renameGroupOverride(oldName, newName) + renameGroupRow(oldName, newName)
    if (n === 0) {
      throw createError({ statusCode: 404, statusMessage: '分组不存在' })
    }
  }

  // 收尾清理：改完名后，覆盖值与配置默认一致的记录不留（覆盖表只存真正偏离项）
  for (const tag of allTags()) {
    const m = listTagGroupOverrides().find((x) => x.tag === tag)
    if (m && m.groupName === categoryOf(tag)?.name) {
      deleteTagGroupOverride(tag)
    }
  }
  // 排序表行名同步（改名组继承原排序位置）
  renameGroupOrderRow(oldName, newName)
  // 站点级显式分组字段同步（选中该组的站跟着改名）
  renameLinksGroup(oldName, newName)
  return { ok: true }
})
