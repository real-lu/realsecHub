import { defineEventHandler } from 'h3'
import { listGroupOrder, listGroups, listTagGroupOverrides } from '../../../tools/links/db'
import { linkCategories } from '#shared/link-categories'

/**
 * 薄接口层：分组状态全量 —— 标签覆盖映射 + 显式自定义组 + 隐藏组 + 分组排序。
 * order 为完整可见组序列（排序表主链 + 缺行组按默认序补齐），不含「其他」与隐藏组。
 */
export default defineEventHandler(() => {
  const groups = listGroups()
  const customGroups = groups.filter((g) => !g.hidden).map((g) => g.name)
  const hidden = groups.filter((g) => g.hidden).map((g) => g.name)

  const visible: string[] = linkCategories.map((c) => c.name).filter((gn) => !hidden.includes(gn))
  for (const gn of customGroups) {
    if (!visible.includes(gn)) visible.push(gn)
  }
  const saved = listGroupOrder().map((r) => r.name).filter((gn) => visible.includes(gn))
  for (const gn of visible) {
    if (!saved.includes(gn)) saved.push(gn)
  }

  return {
    mappings: listTagGroupOverrides(),
    groups: customGroups,
    hidden,
    order: saved
  }
})
