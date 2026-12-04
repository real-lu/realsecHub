import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { listGroupOrder, listGroups, restoreGroup, upsertGroupOrder } from '../../../../tools/links/db'
import { linkCategories } from '#shared/link-categories'

/**
 * 薄接口层：恢复隐藏的分组（内置组），组内标签回到默认归属。
 * 排序上插回到默认配置位置附近（前/后已排序组的 seq 中值）。
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ name?: unknown }>(event)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 20) {
    throw createError({ statusCode: 400, statusMessage: '分组名不合法' })
  }
  if (!listGroups().some((g) => g.name === name && g.hidden)) {
    throw createError({ statusCode: 404, statusMessage: '该分组不在隐藏列表中' })
  }

  restoreGroup(name)

  // 按默认序定位恢复组，取前/后已排序邻组的 seq 中值插入
  const hiddenNow = new Set(listGroups().filter((g) => g.hidden).map((g) => g.name))
  const defaultOrder: string[] = linkCategories.map((c) => c.name).filter((n) => !hiddenNow.has(n))
  for (const gn of listGroups().filter((g) => !g.hidden).map((g) => g.name)) {
    if (!defaultOrder.includes(gn)) defaultOrder.push(gn)
  }
  const pos = defaultOrder.indexOf(name)
  const seqs = new Map(listGroupOrder().map((r) => [r.name, r.seq]))
  let prevSeq: number | null = null
  for (let i = pos - 1; i >= 0; i--) {
    const s = seqs.get(defaultOrder[i])
    if (s !== undefined) {
      prevSeq = s
      break
    }
  }
  let nextSeq: number | null = null
  for (let i = pos + 1; i < defaultOrder.length; i++) {
    const s = seqs.get(defaultOrder[i])
    if (s !== undefined) {
      nextSeq = s
      break
    }
  }
  const seq =
    prevSeq !== null && nextSeq !== null
      ? (prevSeq + nextSeq) / 2
      : prevSeq !== null
        ? prevSeq + 1
        : nextSeq !== null
          ? nextSeq - 1
          : 0
  upsertGroupOrder(name, seq)

  return { ok: true, name }
})
