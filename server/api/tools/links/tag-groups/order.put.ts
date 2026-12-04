import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { listGroups, setGroupOrder } from '../../../../tools/links/db'
import { linkCategories } from '#shared/link-categories'

/**
 * 薄接口层：保存分组排序（全量可见组顺序；「其他」恒末不入表）。
 * 校验 order 集合必须与当前可见组集合一致，防止前端状态过期误写。
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ order?: unknown }>(event)
  if (!Array.isArray(body?.order) || body.order.some((n) => typeof n !== 'string')) {
    throw createError({ statusCode: 400, statusMessage: 'order 必须是字符串数组' })
  }
  const order = [...new Set((body.order as string[]).map((n) => n.trim()).filter(Boolean))]
  if (order.length > 40) {
    throw createError({ statusCode: 400, statusMessage: '分组数量超限' })
  }

  const groups = listGroups()
  const hidden = new Set(groups.filter((g) => g.hidden).map((g) => g.name))
  const expected: string[] = linkCategories.map((c) => c.name).filter((n) => !hidden.has(n))
  for (const gn of groups.filter((g) => !g.hidden).map((g) => g.name)) {
    if (!expected.includes(gn)) expected.push(gn)
  }
  if ([...order].sort().join('|') !== [...expected].sort().join('|')) {
    throw createError({ statusCode: 400, statusMessage: '分组列表与当前不一致，请刷新后重试' })
  }

  setGroupOrder(order)
  return { ok: true, order }
})
