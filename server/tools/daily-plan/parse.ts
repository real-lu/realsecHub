/**
 * 每日计划 —— 拆分与 AI 增强层。
 * 「生成今日计划」走本地按行拆分（秒回、永不因模型故障不可用）；
 * 「AI 整理」是独立可选动作：为已有任务补时间段/轻重/分类，失败向上抛（显式请求必须给真结果，不静默降级）。
 */

import { z } from 'zod'
import { llmChat } from '../../lib/llm'

// --- 1. AI 整理的输出契约（zod 即接口文档） ---
const EnhancedSchema = z.object({
  id: z.number(),
  timeSlot: z.string().optional(),
  priority: z.enum(['high', 'medium', 'low']).optional(),
  category: z.enum(['work', 'study', 'life']).optional()
})
const EnhanceResultSchema = z.object({ tasks: z.array(EnhancedSchema).min(1) })

export interface EnhancedTask extends z.infer<typeof EnhancedSchema> {}

// --- 2. 提示词 ---
const ENHANCE_PROMPT = `你是待办增强器。输入 JSON 数组 [{"id":1,"name":"事项"}]，为每个任务补充元数据，输出：
{"tasks":[{"id":1,"timeSlot":"时间段","priority":"high|medium|low","category":"work|study|life"}]}

规则：
1. id 原样返回，不许增删任务
2. timeSlot 仅当名称含时间信息（如 09:00、上午、晚饭后）才填，否则省略该字段
3. priority 按紧急/重要等关键词判断，无依据则省略
4. category 按关键词归类：work（会议/汇报/代码/上线/客户）、study（读书/课程/刷题/复习/论文）、life（买菜/健身/家人/缴费/打扫）；判断不了就省略
5. 无法确定的字段一律省略，不要编造
只输出 JSON 本体，不要 markdown 代码块，不要任何解释。`

// --- 3. 对外入口 ---

/** 本地拆分零散待办：按行剥序号/项目符号，空行过滤。 */
export function parsePlanLocal(rawText: string): { name: string }[] {
  return rawText
    .split('\n')
    .map((line) => line.trim().replace(/^[-*·•]\s*|^\d+[.、)]\s*/, '').trim())
    .filter(Boolean)
    .map((name) => ({ name }))
}

/** AI 整理：为任务列表补元数据，返回与输入 id 对应的增强结果。 */
export async function enhancePlanAi(items: { id: number; name: string }[]): Promise<EnhancedTask[]> {
  const out = await llmChat(
    [
      { role: 'system', content: ENHANCE_PROMPT },
      { role: 'user', content: JSON.stringify(items).slice(0, 8 * 1024) }
    ],
    { temperature: 0.1 }
  )

  // 模型偶尔会包一层 ```json 或加前后说明，截取首尾大括号之间再解析
  const cleaned = out.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end <= start) throw new Error('输出中未找到 JSON')
  return EnhanceResultSchema.parse(JSON.parse(cleaned.slice(start, end + 1))).tasks
}
