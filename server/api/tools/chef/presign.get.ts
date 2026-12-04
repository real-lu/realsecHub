import { createError } from '#imports'
import { defineEventHandler, getQuery } from 'h3'
import { buildUploadKey } from '../../../tools/chef'
import { presignPut } from '../../../tools/chef/presign'

/**
 * 薄接口层：获取 OSS 预签名上传地址（本地直签）。
 * 白名单校验 + 随机化 key 在本层完成。
 */
export default defineEventHandler(async (event) => {
  // 1. 读取原始文件名并校验/随机化（chef/{uuid}.{ext}）
  const filename = getQuery(event).filename
  if (typeof filename !== 'string' || !filename.trim()) {
    throw createError({ statusCode: 400, statusMessage: 'filename 不能为空' })
  }
  const { key, ext } = buildUploadKey(filename)

  // 2. 直签并返回浏览器直传所需的三元组（配置缺失时给出可读错误而非笼统 500）
  const contentTypeMap: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp'
  }
  try {
    return presignPut(key, contentTypeMap[ext]!)
  } catch (e) {
    throw createError({
      statusCode: 503,
      statusMessage: e instanceof Error ? e.message : 'OSS 签名失败'
    })
  }
})
