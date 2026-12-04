/**
 * 全站唯一的模型调用出口。
 * 换模型 / 换服务商 / 加日志限流，只改这个文件。
 *
 * 环境变量（见 .env.example）：
 *   LLM_BASE_URL  默认 http://127.0.0.1:11434/v1（本地 Ollama）
 *   LLM_MODEL     默认 qwen3-vl:8b
 *   LLM_API_KEY   默认 ollama（云端 API 时换成真实密钥）
 */

const BASE_URL = process.env.LLM_BASE_URL ?? 'http://127.0.0.1:11434/v1'
const MODEL = process.env.LLM_MODEL ?? 'qwen3-vl:8b'
const API_KEY = process.env.LLM_API_KEY ?? 'ollama'

export type TextPart = { type: 'text'; text: string }
export type ImagePart = { type: 'image_url'; image_url: { url: string } }

/** content 既可以是纯文本，也可以是多模态 parts（文本 + 图片）。 */
export type ChatContent = string | Array<TextPart | ImagePart>

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: ChatContent }

// --- Agent 工具调用相关类型 ---

/** OpenAI function 格式的工具定义 */
export interface ToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

/** 模型发起的一次工具调用 */
export interface ToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

/** Agent 轮消息（比 ChatMessage 多 assistant.tool_calls 与 tool 角色） */
export interface AgentMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: ChatContent | null
  tool_calls?: ToolCall[]
  tool_call_id?: string
}

/** 一轮调用的结果：文本回答或待执行的工具调用 */
export interface AgentTurnResult {
  content: string
  toolCalls: ToolCall[]
  finishReason: string | null
}

interface ChatOptions {
  model?: string
  temperature?: number
  maxTokens?: number
}

/** 单次调用，返回完整文本。externalSignal 触发（如批量取消）时即使未超时也立即中止。 */
export async function llmChat(messages: ChatMessage[], opts: ChatOptions = {}, externalSignal?: AbortSignal): Promise<string> {
  const timeoutSignal = AbortSignal.timeout(120_000) // 单片翻译 2 分钟上限，防上游挂起拖死整个请求
  const signal = externalSignal ? AbortSignal.any([timeoutSignal, externalSignal]) : timeoutSignal
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`
    },
    body: JSON.stringify({
      model: opts.model ?? MODEL,
      messages,
      temperature: opts.temperature,
      max_tokens: opts.maxTokens,
      stream: false
    }),
    signal
  })
  if (!res.ok) {
    throw new Error(`模型接口错误 ${res.status}：${await res.text()}`)
  }
  const json = (await res.json()) as {
    choices: { message: { content: string } }[]
  }
  return json.choices[0]?.message?.content ?? ''
}

// --- Agent 工具调用（私人厨师等需要联网搜索的工具用） ---

interface AgentOptions {
  model?: string
  temperature?: number
  maxTokens?: number
}

/**
 * 流式的一轮 Agent 调用：
 *  - stream：实时输出的文本增量（与 llmChatStream 一致，SSE 已解析）
 *  - result：本轮结束后收敛出的完整结果（含 tool_calls）
 * 工具轮与最终回答轮都走这一个函数，行为与 lc-course 的 stream_mode="messages" 等价。
 */
export async function llmAgentTurnStream(
  messages: AgentMessage[],
  tools: ToolDefinition[],
  opts: AgentOptions = {}
): Promise<{ stream: ReadableStream<Uint8Array>; result: Promise<AgentTurnResult> }> {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`
    },
    body: JSON.stringify({
      model: opts.model ?? MODEL,
      messages,
      tools,
      temperature: opts.temperature,
      stream: true
    })
  })
  if (!res.ok || !res.body) {
    throw new Error(`模型接口错误 ${res.status}：${await res.text()}`)
  }

  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let buffer = ''
  let content = ''
  // tool_calls 以 index 分片到达，按序号拼装
  const toolCallMap = new Map<number, ToolCall>()
  let finishReason: string | null = null
  let resolveResult: (r: AgentTurnResult) => void
  const result = new Promise<AgentTurnResult>((resolve) => {
    resolveResult = resolve
  })

  const stream = res.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const payload = line.slice(6).trim()
          if (payload === '[DONE]') continue
          try {
            const json = JSON.parse(payload) as {
              choices?: {
                delta?: {
                  content?: string
                  finish_reason?: string | null
                  tool_calls?: {
                    index: number
                    id?: string
                    function?: { name?: string; arguments?: string }
                  }[]
                }
                finish_reason?: string | null
              }[]
            }
            const choice = json.choices?.[0]
            const delta = choice?.delta
            // 1. 文本增量：透传给调用方
            if (delta?.content) {
              content += delta.content
              controller.enqueue(encoder.encode(delta.content))
            }
            // 2. 工具调用增量：按 index 拼装
            if (delta?.tool_calls) {
              for (const tc of delta.tool_calls) {
                const existing = toolCallMap.get(tc.index)
                if (!existing) {
                  toolCallMap.set(tc.index, {
                    id: tc.id ?? `call_${tc.index}`,
                    type: 'function',
                    function: {
                      name: tc.function?.name ?? '',
                      arguments: tc.function?.arguments ?? ''
                    }
                  })
                } else {
                  if (tc.function?.name) existing.function.name = tc.function.name
                  if (tc.function?.arguments) existing.function.arguments += tc.function.arguments
                  if (tc.id) existing.id = tc.id
                }
              }
            }
            // 3. 结束原因
            if (delta?.finish_reason || choice?.finish_reason) {
              finishReason = (delta?.finish_reason ?? choice?.finish_reason) ?? null
            }
          } catch {
            // 忽略不完整的 SSE 帧
          }
        }
      },
      flush() {
        resolveResult!({
          content,
          toolCalls: [...toolCallMap.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v),
          finishReason
        })
      }
    })
  )

  return { stream, result }
}

/**
 * 流式调用，返回纯文本 chunk 的字节流（SSE 已在本层解析掉，
 * 调用方拿到的就是可以直接推给浏览器的文本流）。
 */
export async function llmChatStream(
  messages: ChatMessage[],
  opts: ChatOptions = {}
): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`
    },
    body: JSON.stringify({
      model: opts.model ?? MODEL,
      messages,
      temperature: opts.temperature,
      stream: true
    })
  })
  if (!res.ok || !res.body) {
    throw new Error(`模型接口错误 ${res.status}：${await res.text()}`)
  }

  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let buffer = ''

  return res.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const payload = line.slice(6).trim()
          if (payload === '[DONE]') continue
          try {
            const json = JSON.parse(payload) as {
              choices?: { delta?: { content?: string } }[]
            }
            const delta = json.choices?.[0]?.delta?.content
            if (delta) controller.enqueue(encoder.encode(delta))
          } catch {
            // 忽略不完整的 SSE 帧
          }
        }
      }
    })
  )
}
