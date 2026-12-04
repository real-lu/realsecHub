import { defineEventHandler } from 'h3'
import { listOverdue } from '../../../../tools/daily-plan/db'

/** 薄接口层：所有早于今天且未完成的任务（最近的在前）。 */
export default defineEventHandler(() => ({ tasks: listOverdue() }))
