// 旧 /docs 已并入 /blog（文档区下线），302 到文章列表
import { defineEventHandler, sendRedirect } from 'h3'
export default defineEventHandler((event) => sendRedirect(event, '/blog', 302))
