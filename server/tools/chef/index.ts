/**
 * 私人厨师公共层：入参校验与上传 key 构造。
 * 实现层见同目录 agent.ts / store.ts / presign.ts。
 */

// --- 1. 入参校验 ---

// 发送消息的请求体
import { createError } from '#imports'
export interface ChefStreamBody {
  message: string
  imageUrl?: string
  threadId: string
}

// 校验发送消息的入参，不合法直接抛 400
export function validateStreamBody(body: {
  message?: unknown
  imageUrl?: unknown
  threadId?: unknown
}): ChefStreamBody {
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  const threadId = typeof body.threadId === 'string' ? body.threadId.trim() : ''
  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : ''

  if (!message) {
    throw createError({ statusCode: 400, statusMessage: 'message 不能为空' })
  }
  // 文本上限 8KB，防止滥用
  if (message.length > 8 * 1024) {
    throw createError({ statusCode: 400, statusMessage: 'message 过长（上限 8KB）' })
  }
  if (!threadId) {
    throw createError({ statusCode: 400, statusMessage: 'threadId 不能为空' })
  }
  // 图片只允许 https，且是可选字段
  if (imageUrl && !imageUrl.startsWith('https://')) {
    throw createError({ statusCode: 400, statusMessage: 'imageUrl 必须是 https 地址' })
  }

  return { message, imageUrl: imageUrl || undefined, threadId }
}

// --- 2. 上传 key 构造 ---

// 允许上传的图片扩展名白名单
const IMAGE_EXT_WHITELIST = new Set(['jpg', 'jpeg', 'png', 'webp'])

// 校验文件名并生成随机对象 key，避免任意文件名/路径注入
export function buildUploadKey(filename: string): { key: string; ext: string } {
  const ext = filename.includes('.')
    ? filename.split('.').pop()!.toLowerCase()
    : ''
  if (!IMAGE_EXT_WHITELIST.has(ext)) {
    throw createError({
      statusCode: 400,
      statusMessage: '仅支持 jpg / jpeg / png / webp 图片'
    })
  }
  // 随机化 key：chef/{uuid}.{ext}
  const key = `chef/${crypto.randomUUID()}.${ext}`
  return { key, ext }
}
