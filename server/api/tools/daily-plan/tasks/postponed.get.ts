import { defineEventHandler } from 'h3'
import { listPostponed } from '../../../../tools/daily-plan/db'

/** 薄接口层：今天顺延到明天的任务（挪回候选）。 */
export default defineEventHandler(() => ({ tasks: listPostponed() }))
