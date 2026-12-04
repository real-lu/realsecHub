/**
 * 全站工具清单（唯一数据源）：header hover 下拉、工具列表页、页脚工具列共用。
 * 新增工具只改这里，三处展示自动同步。
 */

export interface ToolMeta {
  to: string
  name: string
  kind: string
  ai: boolean
  desc: string
  /** 首页橱窗编号（01 起）；无值不进橱窗 */
  no?: string
  /** 橱窗一句话卖点 */
  sell?: string
  /** 橱窗技术标签 */
  tech?: string[]
}

/** 顺序即下拉展示顺序（按使用频率排）。 */
export const TOOLS: ToolMeta[] = [
  {
    to: '/tools/ai/daily-plan',
    name: '每日计划',
    kind: 'AI 工具',
    ai: true,
    desc: '粘贴零散待办，AI 整理成今日计划，打卡追踪与每日复盘',
    no: '01',
    sell: '零散待办进，结构计划出；习惯打卡与灵感收集同屏一体',
    tech: ['LLM 解析', 'SQLite WAL', '语音输入']
  },
  {
    to: '/tools/links',
    name: '导航收藏',
    kind: 'AI 工具',
    ai: true,
    desc: '粘贴网址一键收藏，AI 补全名称/描述/标签，标签过滤随取随用',
    no: '02',
    sell: '网址粘贴即收藏，AI 补全元信息，标签分组双视图随取随用',
    tech: ['LLM 补全', '标签分组', '导入脚本']
  },
  {
    to: '/tools/prompts',
    name: '知识卡片',
    kind: 'AI 工具',
    ai: true,
    desc: '提示词、方法与灵感集中存放，AI 只整理格式不动语义，原文可回溯，标签与类型过滤随取随用',
    no: '03',
    sell: '提示词、经验与灵感一库存放，AI 只整理格式不动语义，原文永远可回溯',
    tech: ['LLM 整理', '原文回溯', '类型过滤']
  },
  {
    to: '/tools/ai/chef',
    name: '私人厨师',
    kind: 'AI 工具',
    ai: true,
    desc: '拍下食材，AI 厨师识图联网搜菜谱，出结构化推荐报告',
    no: '04',
    sell: '拍下食材照片，AI 识图联网搜菜谱，输出结构化推荐报告',
    tech: ['视觉模型', '联网搜索']
  }
]
