import { defineEventHandler } from 'h3'
import { listGroups } from '../../../../tools/prompts/db'

/** 薄接口层：全部提示词集列表（子阶段由前端从 prompts 全量里按 groupId 拆）。 */
export default defineEventHandler(() => {
  return { groups: listGroups() }
})
