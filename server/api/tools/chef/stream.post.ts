import { defineEventHandler, readBody, sendStream } from 'h3'
import { validateStreamBody } from '../../../tools/chef'
import { streamChefReply } from '../../../tools/chef/agent'

/**
 * 薄接口层：流式对话（LangGraph 实现）。
 * 会话由检查点自动持久化（含用户输入），无需手工落库。
 */
export default defineEventHandler(async (event) => {
  // 1. 校验入参
  const body = validateStreamBody(await readBody(event) ?? {})

  // 2. 构造响应流：Agent 的文本增量直接推进去
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let emitted = false // 是否已向浏览器流出过文本（区分"全无输出"与"部分输出"）
      try {
        await streamChefReply({
          message: body.message,
          imageUrl: body.imageUrl,
          threadId: body.threadId,
          onDelta: (text) => {
            // 客户端断开时 enqueue 会抛错，借此中断整个生成循环
            emitted = true
            controller.enqueue(encoder.encode(text))
          }
        })
      } catch (e) {
        // 流中异常：错误文本接在末尾
        const msg = e instanceof Error ? e.message : String(e)
        console.error(`[chef] 生成失败 thread=${body.threadId}:`, msg, e instanceof Error ? e.stack : '')
        const fallback = emitted
          ? '\n\n（生成中断，请重试）'
          : '信息检索失败，试试看手动输入食物列表？'
        try {
          controller.enqueue(encoder.encode(fallback))
        } catch {}
      } finally {
        controller.close()
      }
    }
  })

  return sendStream(event, stream)
})
