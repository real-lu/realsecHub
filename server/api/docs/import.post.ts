// 网址一键收录（流式）：抓取 → 提正文 → 翻译 → 落库，全程 NDJSON 步骤流
import { createError } from '#imports'
import { defineEventHandler, readBody } from 'h3'
import { assertPublicUrl } from '../../utils/safe-url'
import { githubRawToBlob, importFromUrl, normalizeUrl } from '../../tools/docs-import/extract'
import { hasSourceUrl } from '../../tools/docs-import/db'
import { finishImport, ndjsonStream } from '../../tools/docs-import/stream'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ url?: unknown; translate?: unknown }>(event)
  const url = typeof body?.url === 'string' ? body.url.trim() : ''
  const translate = body?.translate === true
  if (!/^https?:\/\/\S+$/.test(url)) {
    throw createError({ statusCode: 400, statusMessage: '请填写合法网址（http/https 开头）' })
  }
  // 只代抓公网地址，防止被拿去探服务器内网
  await assertPublicUrl(url)
  // GitHub 同一文件存在 blob/raw 两种链接形态，任一形态收录过都算重复
  if (hasSourceUrl(url) || hasSourceUrl(normalizeUrl(url)) || hasSourceUrl(githubRawToBlob(url))) {
    throw createError({ statusCode: 409, statusMessage: '这篇文章已经收录过了，去 /blog 看看' })
  }

  const t0 = Date.now()
  return ndjsonStream(event, async (send, clientGone) => {
    const result = await importFromUrl(url, translate, send)
    finishImport(send, result, url, t0, clientGone)
  })
})
