import { defineEventHandler } from 'h3'
import { getStats } from '../../../tools/daily-plan/db'

/** 薄接口层：近 7 日完成数、本周完成率、连续打卡。 */
export default defineEventHandler(() => getStats())
