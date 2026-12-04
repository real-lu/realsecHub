import { defineEventHandler } from 'h3'
import { listPrompts } from '../../../tools/prompts/db'

/** 薄接口层：全量提示词列表（数据量小，搜索/过滤由前端做）。 */
export default defineEventHandler(() => {
  return { prompts: listPrompts() }
})
