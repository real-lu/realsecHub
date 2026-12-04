import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { allTags, renameTag } from '../../../../tools/links/db'

/**
 * 薄接口层：标签重命名（全库站点标签批量替换）。
 * 重名（小写不敏感，含大小写变体）直接拒绝，防止出现两套写法。
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ oldName?: unknown; newName?: unknown }>(event)
  const oldName = typeof body?.oldName === 'string' ? body.oldName.trim().slice(0, 30) : ''
  const newName = typeof body?.newName === 'string' ? body.newName.trim().slice(0, 30) : ''
  if (!oldName || !newName) {
    throw createError({ statusCode: 400, statusMessage: '新旧标签名都不能为空' })
  }
  if (oldName.toLowerCase() === newName.toLowerCase()) {
    throw createError({ statusCode: 400, statusMessage: '新标签名与原名相同' })
  }

  // 重名（小写不敏感）拒绝
  const existing = new Set(allTags().map((t) => t.toLowerCase()))
  if (existing.has(newName.toLowerCase())) {
    throw createError({ statusCode: 409, statusMessage: `标签「${newName}」已存在，不能重复` })
  }
  if (!existing.has(oldName.toLowerCase())) {
    throw createError({ statusCode: 404, statusMessage: '标签不存在（可能已被改名或删除）' })
  }

  const renamed = renameTag(oldName, newName)
  return { ok: true, renamed }
})
