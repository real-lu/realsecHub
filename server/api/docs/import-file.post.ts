// 上传文件收录（流式）：PDF 走结构化提取全套（分栏/代码块/图表渲染 + 翻译）
import { createError } from '#imports'
import { defineEventHandler, readMultipartFormData } from 'h3'
import { importFromPdfFile } from '../../tools/docs-import/extract'
import { finishImport, ndjsonStream } from '../../tools/docs-import/stream'

const MAX_UPLOAD = 10 * 1024 * 1024

export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  const file = parts?.find((p) => p.name === 'file')
  const translate = parts?.find((p) => p.name === 'translate')?.data.toString() === 'true'
  if (!file?.data?.length) {
    throw createError({ statusCode: 400, statusMessage: '没有收到文件' })
  }
  const name = file.filename || 'upload.pdf'
  if (!/\.pdf$/i.test(name)) {
    throw createError({ statusCode: 400, statusMessage: '仅支持 PDF 文件（.md/.txt 请走「粘贴文本」，内容会自动读入）' })
  }
  if (file.data.length > MAX_UPLOAD) {
    throw createError({ statusCode: 400, statusMessage: `PDF 超过 ${Math.round(MAX_UPLOAD / 1024 / 1024)}MB 上限` })
  }

  const t0 = Date.now()
  return ndjsonStream(event, async (send, clientGone) => {
    const result = await importFromPdfFile(new Uint8Array(file.data), name, translate, send)
    finishImport(send, result, `file:${result.slug}:${t0}`, t0, clientGone)
  })
})
