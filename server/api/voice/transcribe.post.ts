/** 语音转文字薄接口：接收 WAV 录音，校验后转发智谱 ASR（server/lib/asr.ts），返回 { text }。 */

import { createError, defineEventHandler, readMultipartFormData } from 'h3'
import { asrTranscribe } from '../../lib/asr'

/** 从 WAV 头读小端无符号 32 位整数（标准 44 字节头内的 byteRate/dataSize 等）。 */
function readU32(d: Uint8Array, off: number): number {
  return (d[off]! | (d[off + 1]! << 8) | (d[off + 2]! << 16) | (d[off + 3]! << 24)) >>> 0
}

export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  const file = parts?.find((p) => p.name === 'file')
  if (!file || !file.data?.length) {
    throw createError({ statusCode: 400, message: '缺少音频文件' })
  }
  if (!file.filename?.toLowerCase().endsWith('.wav')) {
    throw createError({ statusCode: 400, message: '仅支持 WAV 格式' })
  }
  if (file.data.length > 25 * 1024 * 1024) {
    throw createError({ statusCode: 400, message: '音频文件超过 25MB 上限' })
  }

  // WAV 头预检时长：data 块字节数 ÷ byteRate ≈ 秒数，超 30 秒直接拒绝，不白跑智谱
  const d = file.data
  const isRiff =
    d.length >= 44 && d[0] === 0x52 && d[1] === 0x49 && d[2] === 0x46 && d[3] === 0x46
  if (!isRiff) {
    throw createError({ statusCode: 400, message: '无效的 WAV 文件' })
  }
  const byteRate = readU32(d, 28)
  const dataSize = readU32(d, 40)
  if (!byteRate || !dataSize) {
    throw createError({ statusCode: 400, message: '无效的 WAV 文件头' })
  }
  if (dataSize / byteRate > 30.5) {
    throw createError({ statusCode: 400, message: '音频超过 30 秒上限' })
  }

  try {
    const text = await asrTranscribe(new Blob([d]), file.filename)
    return { text }
  } catch (e: unknown) {
    throw createError({
      statusCode: 502,
      message: e instanceof Error ? e.message : '语音转写失败'
    })
  }
})
