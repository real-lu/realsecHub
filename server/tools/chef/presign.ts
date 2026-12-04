/**
 * 私人厨师图片上传：阿里云 OSS 预签名直签。
 * 对应 lc-course 里 FastAPI /oss/presign 的职能，密钥从环境变量读取。
 */

import OSS from 'ali-oss'

// --- 1. 配置 ---
const REGION = process.env.OSS_REGION ?? 'oss-cn-beijing'
const BUCKET = process.env.OSS_BUCKET ?? ''
const ACCESS_KEY_ID = process.env.OSS_ACCESS_KEY_ID ?? ''
const ACCESS_KEY_SECRET = process.env.OSS_ACCESS_KEY_SECRET ?? ''

let client: OSS | null = null

// 惰性创建客户端（未配置密钥时调用 presign 会给出明确错误）
function getClient(): OSS {
  if (!BUCKET || !ACCESS_KEY_ID || !ACCESS_KEY_SECRET) {
    throw new Error('OSS 未配置：请在 .env 设置 OSS_BUCKET / OSS_ACCESS_KEY_ID / OSS_ACCESS_KEY_SECRET / OSS_REGION')
  }
  if (!client) {
    client = new OSS({
      region: REGION,
      bucket: BUCKET,
      accessKeyId: ACCESS_KEY_ID,
      accessKeySecret: ACCESS_KEY_SECRET
    })
  }
  return client
}

// --- 2. 对外接口 ---
export interface PresignResult {
  uploadUrl: string
  contentType: string
  accessUrl: string
}

// 生成 PUT 预签名（600 秒有效），浏览器拿到后直传 OSS
export function presignPut(key: string, contentType: string): PresignResult {
  const oss = getClient()
  const uploadUrl = oss.signatureUrl(key, {
    method: 'PUT',
    expires: 600,
    'Content-Type': contentType
  })
  return {
    uploadUrl,
    contentType,
    accessUrl: `https://${BUCKET}.${REGION}.aliyuncs.com/${key}`
  }
}
