import { createError } from '#imports'
import { defineEventHandler, getRouterParam } from 'h3'
import { restorePrompt } from '../../../../tools/prompts/db'

/** 薄接口层：恢复原格式（content 回最初粘贴原文，清空整理标记）。 */
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }

  const prompt = restorePrompt(id)
  if (!prompt) {
    throw createError({ statusCode: 404, statusMessage: '提示词不存在' })
  }
  return { prompt }
})
