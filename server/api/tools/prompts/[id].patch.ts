import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { isPromptKind, updatePrompt, type PromptPatch } from '../../../tools/prompts/db'

/** 薄接口层：编辑提示词（改 content 不动原文留存；originalContent 仅首次整理时补写）。 */
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }

  const body = await readBody<Record<string, unknown>>(event)
  const patch: PromptPatch = {}

  if (typeof body?.title === 'string' && body.title.trim()) patch.title = body.title
  if (typeof body?.content === 'string' && body.content.trim()) patch.content = body.content
  if (typeof body?.originalContent === 'string' && body.originalContent.trim()) patch.originalContent = body.originalContent
  if (typeof body?.description === 'string') patch.description = body.description
  if (Array.isArray(body?.tags)) patch.tags = (body.tags as unknown[]).filter((t): t is string => typeof t === 'string')
  if (typeof body?.pinned === 'boolean') patch.pinned = body.pinned
  // 卡片类型：合法枚举才更新
  if (isPromptKind(body?.kind)) patch.kind = body.kind
  // 集归属：number 移入（追加末位）/ null 移出；stageOrder 供上移下移交换
  if (typeof body?.groupId === 'number' && Number.isInteger(body.groupId)) patch.groupId = body.groupId
  else if (body?.groupId === null) patch.groupId = null
  if (typeof body?.stageOrder === 'number' && Number.isInteger(body.stageOrder)) patch.stageOrder = body.stageOrder

  const prompt = updatePrompt(id, patch)
  if (!prompt) {
    throw createError({ statusCode: 404, statusMessage: '提示词不存在' })
  }
  return { prompt }
})
