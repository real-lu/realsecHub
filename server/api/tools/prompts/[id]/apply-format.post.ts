import { createError } from '#imports'
import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { applyFormatted } from '../../../../tools/prompts/db'

/** 薄接口层：应用 AI 整理版（content 换新；原文只在首次整理时留存）。 */
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'id 不合法' })
  }

  const body = await readBody<{ formatted?: unknown }>(event)
  const formatted = typeof body?.formatted === 'string' ? body.formatted : ''
  if (!formatted.trim()) {
    throw createError({ statusCode: 400, statusMessage: '整理版正文不能为空' })
  }

  const prompt = applyFormatted(id, formatted)
  if (!prompt) {
    throw createError({ statusCode: 404, statusMessage: '提示词不存在' })
  }
  return { prompt }
})
