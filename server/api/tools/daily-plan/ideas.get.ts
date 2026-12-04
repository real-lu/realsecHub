/** 薄接口层：全部灵感（待处理在前，已处理在后）。 */
import { defineEventHandler } from 'h3'
import { listIdeas } from '../../../tools/daily-plan/db'

export default defineEventHandler(() => ({ ideas: listIdeas() }))
