import { defineEventHandler } from 'h3'
import { listLinks } from '../../../tools/links/db'

/** 薄接口层：全量返回（量小，过滤在前端做）。 */
export default defineEventHandler(() => {
  return { links: listLinks() }
})
