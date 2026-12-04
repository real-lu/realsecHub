/**
 * 私人厨师 Agent —— LangChain/LangGraph 实现（唯一生产版本）。
 * 原生 TS 实现已退役，见 git 历史首个快照。
 *
 * 结构对照：
 *   手写 fetch+SSE（旧 llm.ts 路径） →  ChatOpenAI（@langchain/openai）
 *   手写工具调用循环               →  createReactAgent（@langchain/langgraph）
 *   better-sqlite3 消息表          →  SqliteSaver 检查点（自动记忆，无需手工回放历史）
 *
 * 模型出口复用 .env 的 LLM_* 三项（智谱/DashScope/Ollama 通用）。
 */

import { ChatOpenAI } from '@langchain/openai'
import { tool } from '@langchain/core/tools'
import { HumanMessage, ToolMessage } from '@langchain/core/messages'
import type { BaseMessage, MessageContentComplex } from '@langchain/core/messages'
import { createReactAgent } from '@langchain/langgraph/prebuilt'
import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite'
import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'

// --- 1. 系统提示词 ---
const SYSTEM_PROMPT = `你是一名私人厨师。收到用户提供的食材照片或清单后，请按以下流程操作：
1. 识别和评估食材：若用户提供照片，首先辨识所有可见食材。基于食材的外观状态，评估其新鲜度与可用量，整理出一份"当前可用食材清单"。
2. 智能食谱检索：优先调用 tavily_search 工具，以"可用食材清单"为核心关键词，查找可行菜谱。
3. 多维度评估与排序：从营养价值和制作难度两个维度对检索到的候选食谱进行量化打分，并根据得分排序，制作简单且营养丰富的排名靠前。
4. 结构化方案输出：把排序后的食谱整理为一份结构清晰的 Markdown 建议报告，包含食谱信息、得分、推荐理由、食谱的参考链接，帮助用户快速做出决策。

请严格按照流程，优先调用 tavily_search 工具搜索食谱，搜索不到的情况下才能自己发挥。`

// --- 2. 模型与工具 ---

// ChatOpenAI 配 baseURL 即可通吃 OpenAI 兼容服务（智谱/DashScope/Ollama）
const llm = new ChatOpenAI({
  model: process.env.LLM_MODEL ?? 'glm-4.5v',
  apiKey: process.env.LLM_API_KEY ?? 'ollama',
  configuration: { baseURL: process.env.LLM_BASE_URL ?? 'http://127.0.0.1:11434/v1' }
})

// Tavily 工具：入参用 zod schema 声明（框架据此生成 function calling 定义）
const tavilySearch = tool(
  async ({ query }) => {
    const key = process.env.TAVILY_API_KEY
    if (!key) return '搜索工具未配置（缺少 TAVILY_API_KEY），请基于已有知识回答。'
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ query, max_results: 5 })
    })
    if (!res.ok) return `搜索失败（HTTP ${res.status}），请换关键词再搜，或基于已有知识回答。`
    const json = (await res.json()) as { results?: { title?: string; url?: string; content?: string }[] }
    const lines = (json.results ?? []).map(
      (r, i) => `${i + 1}. ${r.title ?? ''}\n   ${r.url ?? ''}\n   ${(r.content ?? '').slice(0, 300)}`
    )
    return lines.length ? lines.join('\n') : '没有搜到相关结果，请换关键词或基于已有知识回答。'
  },
  {
    name: 'tavily_search',
    description: '联网搜索菜谱、食材搭配与烹饪信息，返回搜索结果摘要',
    schema: z.object({ query: z.string().describe('搜索关键词，例如"番茄 鸡蛋 家常菜谱"') })
  }
)

// --- 3. 会话记忆：SqliteSaver 检查点 ---
const dataDir = path.join(process.cwd(), '.data')
mkdirSync(dataDir, { recursive: true })
const db = new Database(path.join(dataDir, 'chef-lc.db'))
const checkpointer = new SqliteSaver(db)

// --- 4. Agent 本体：createReactAgent 内置"模型→工具→回填→再模型"循环 ---
const chefAgent = createReactAgent({
  llm,
  tools: [tavilySearch],
  prompt: SYSTEM_PROMPT,
  checkpointer
})

// thread_id 即会话标识，检查点按它分组
function configOf(threadId: string) {
  return { configurable: { thread_id: threadId } }
}

// --- 5. 工具函数：从消息里取文本 / 图片 ---

// content 可能是字符串、多模态数组，或流式中间态的 undefined（如纯 tool_call 分片），统一取纯文本
function textOf(content: string | MessageContentComplex[] | undefined | null): string {
  if (!content) return ''
  if (typeof content === 'string') return content
  return content
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('')
}

// 取消息里的全部图片 URL（image_url 类型的 part）
function imagesOf(msg: BaseMessage): string[] {
  if (!msg.content || typeof msg.content === 'string') return []
  return msg.content
    .filter((p): p is { type: 'image_url'; image_url: { url: string } } => p.type === 'image_url')
    .map((p) => p.image_url.url)
}

// 是否用户消息（回放/图片提升时过滤用）
function isHuman(msg: BaseMessage): boolean {
  return msg.getType() === 'human'
}

// --- 6. 对外：流式对话（图片提升 + 1301 审核容错） ---

export interface StreamChefInput {
  message: string
  imageUrl?: string
  threadId: string
  onDelta: (text: string) => void
}

/**
 * 跑一轮完整对话并流式透出文本增量。
 *  a. 图片提升——智谱只识别"最后一条 user 消息"里的图，追问时把会话里
 *     最近一次的图片附加到本轮输入上（检查点历史由框架自动带上，无需手工拼）；
 *  b. 1301 容错——平台审核拦截带搜索结果的请求时，改写检查点里的工具结果
 *     为安全提示，从断点恢复重跑一次（LangGraph 的状态编辑 + 断点续跑）。
 */
export async function streamChefReply(input: StreamChefInput): Promise<string> {
  // 1. 本轮没传图时，从检查点历史里提升最近一次的图片
  let lastImage = input.imageUrl
  if (!lastImage) {
    const state = await chefAgent.getState(configOf(input.threadId))
    const msgs: BaseMessage[] = (state?.values as { messages?: BaseMessage[] } | undefined)?.messages ?? []
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i]
      if (!isHuman(m)) continue
      const urls = imagesOf(m)
      if (urls.length) {
        lastImage = urls[0]
        break
      }
    }
  }

  // 2. 组输入：有图走多模态 parts，无图走纯文本
  const human = lastImage
    ? new HumanMessage({
        content: [
          { type: 'image_url', image_url: { url: lastImage } },
          { type: 'text', text: input.message }
        ]
      })
    : new HumanMessage(input.message)

  // 3. 流式跑 agent：streamMode 'messages' 拿模型 token 级增量
  //    注意：必须用字符串形式；数组形式会把事件包装成 [模式名, 数据]，且 ToolMessage 也会流出，需按类型过滤
  let answer = ''
  const consume = async (eventStream: AsyncGenerator<unknown[], void, void>) => {
    for await (const ev of eventStream) {
      const chunk = ev[0] as BaseMessage | undefined
      // 'messages' 模式也会发出 ToolMessage/人消息，只透出 AI 的文本增量
      if (!chunk || chunk.getType() !== 'ai') continue
      const text = textOf(chunk.content)
      if (text) {
        answer += text
        input.onDelta(text)
      }
    }
  }

  try {
    const stream = await chefAgent.stream(
      { messages: [human] },
      { ...configOf(input.threadId), streamMode: 'messages' as 'messages' }
    )
    await consume(stream as unknown as AsyncGenerator<unknown[], void, void>)
    return answer
  } catch (e) {
    // 4. 智谱 1301 容错：仅当历史里确有工具结果可丢弃时才重试一次
    const msg = e instanceof Error ? e.message : String(e)
    if (!msg.includes('1301')) throw e
    const state = await chefAgent.getState(configOf(input.threadId))
    const msgs: BaseMessage[] = (state?.values as { messages?: BaseMessage[] } | undefined)?.messages ?? []
    const toolMsgs = msgs.filter((m) => m.getType() === 'tool')
    if (!toolMsgs.length) throw e
    // 改写检查点：把工具结果替换为安全提示（同 id 覆盖，LangGraph 按 id 去重）
    await chefAgent.updateState(
      configOf(input.threadId),
      {
        messages: toolMsgs.map(
          (m) =>
            new ToolMessage({
              id: m.id,
              tool_call_id: (m as unknown as { tool_call_id: string }).tool_call_id,
              content: '搜索结果未通过平台内容审核，已丢弃。请基于已有知识直接给出推荐，不要再调用搜索工具。'
            })
        )
      }
    )
    // 5. 断点恢复：输入 null 表示从最后检查点继续，重跑被打断的 agent 节点
    const retry = await chefAgent.stream(
      null as unknown as { messages: BaseMessage[] },
      { ...configOf(input.threadId), streamMode: 'messages' as 'messages' }
    )
    await consume(retry as unknown as AsyncGenerator<unknown[], void, void>)
    return answer
  }
}

// --- 7. 对外：历史回放 / 清空（供接口层调用） ---

export interface HistoryMessage {
  role: 'user' | 'assistant'
  text: string
  images: string[]
}

// 从检查点读会话
export async function listHistory(threadId: string): Promise<HistoryMessage[]> {
  const state = await chefAgent.getState(configOf(threadId))
  const msgs: BaseMessage[] = (state?.values as { messages?: BaseMessage[] } | undefined)?.messages ?? []
  const out: HistoryMessage[] = []
  for (const m of msgs) {
    const type = m.getType()
    if (type === 'human') {
      out.push({ role: 'user', text: textOf(m.content), images: imagesOf(m) })
    } else if (type === 'ai') {
      const text = textOf(m.content)
      if (text) out.push({ role: 'assistant', text, images: [] })
    }
    // tool / system 消息不回放给前端
  }
  return out
}

// 清空会话：删掉该 thread 的全部检查点
export async function clearHistory(threadId: string): Promise<void> {
  await checkpointer.deleteThread(threadId)
}
