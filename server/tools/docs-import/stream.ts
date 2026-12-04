/**
 * 收录类端点共用：NDJSON 步骤流封装。
 * 把「包 ReadableStream + send + 错误兜底 + done 收尾」的样板收拢，三个收录端点共用。
 */
import { H3Event, sendStream, setResponseHeader } from 'h3'
import type { ImportStep } from './extract'
import { insertAssets, insertDoc } from './db'

type Send = (s: ImportStep) => void

/** 包一层 NDJSON 流：run 内逐步 send，异常自动转 error 行，最后 close；clientGone 用于检测用户中途断开（取消收录）。 */
export function ndjsonStream(
  event: H3Event,
  run: (send: Send, clientGone: () => boolean) => Promise<void>
): unknown {
  const encoder = new TextEncoder()
  // 请求对象在 body 消费后就 destroyed，不能用；正确信号是响应流 close 且尚未写完
  let gone = false
  event.node.res.on('close', () => {
    if (!event.node.res.writableEnded) gone = true
  })
  setResponseHeader(event, 'content-type', 'application/x-ndjson')
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send: Send = (s) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(s)}\n`))
        } catch {} // 客户端断开时静默，由 finally 收尾
      }
      try {
        await run(send, () => gone)
      } catch (e) {
        const msg = e instanceof Error ? e.message : '收录失败，稍后再试'
        console.error(`[docs-import] 失败: ${msg}`)
        send({ phase: 'error', text: msg, level: 'error' })
      } finally {
        controller.close()
      }
    }
  })
  return sendStream(event, stream)
}

/** 落库（文档 + 图片）并推送 done 步骤，三个端点共用收尾；slug 冲突转友好提示而非裸 sqlite 报错；客户端已断开则放弃落库。 */
export function finishImport(
  send: Send,
  result: { slug: string; title: string; content: string; notice: string; translated: boolean; images: { name: string; page: number; data: Uint8Array }[] },
  sourceUrl: string,
  t0: number,
  clientGone?: () => boolean
): void {
  if (clientGone?.()) {
    console.log(`[docs-import] 客户端已断开，放弃落库 ${sourceUrl}`)
    return
  }
  try {
    insertDoc({
      slug: result.slug,
      title: result.title,
      content: result.content,
      sourceUrl,
      translated: result.translated
    })
  } catch (e) {
    if (e instanceof Error && /UNIQUE/i.test(e.message)) {
      send({
        phase: 'error',
        text: '这篇之前收录过（可能用了不同形式的链接），去 /docs 找找，或先删掉旧版再收',
        level: 'error'
      })
      return
    }
    throw e
  }
  if (result.images.length) insertAssets(result.slug, result.images)
  send({
    phase: 'done',
    text: `已收录 · ${result.slug}`,
    result: {
      slug: result.slug,
      title: result.title,
      notice: result.notice,
      seconds: Number(((Date.now() - t0) / 1000).toFixed(1))
    }
  })
  console.log(`[docs-import] 完成 ${((Date.now() - t0) / 1000).toFixed(1)}s ${sourceUrl}`)
}
