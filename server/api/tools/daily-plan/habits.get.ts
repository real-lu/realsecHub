/** 薄接口层：全部习惯（含今日打卡状态、连续天数、累计天数）。 */
import { defineEventHandler } from 'h3'
import { listHabits } from '../../../tools/daily-plan/db'

export default defineEventHandler(() => ({ habits: listHabits() }))
