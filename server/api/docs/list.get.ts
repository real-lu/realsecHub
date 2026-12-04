// 收录文档列表（不含正文，按收录时间倒序）
import { defineEventHandler } from 'h3'
import { listDocs } from '../../tools/docs-import/db'

export default defineEventHandler(() => {
  return { docs: listDocs() }
})
