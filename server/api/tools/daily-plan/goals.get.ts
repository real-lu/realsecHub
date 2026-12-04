import { defineEventHandler } from 'h3'
import { listGoals } from '../../../tools/daily-plan/db'

/** 薄接口层：目标列表（子任务已嵌套）。 */
export default defineEventHandler(() => ({ goals: listGoals() }))
