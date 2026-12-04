// 按 slug 取收录文档并渲染为安全 HTML（markdown-it html:false，原始 HTML 一律转义，天然防 XSS）
import { defineEventHandler, getQuery } from 'h3'
import MarkdownIt from 'markdown-it'
import { getDocBySlug } from '../../tools/docs-import/db'

const mdRenderer = new MarkdownIt({ html: false, linkify: true })

// 链接一律新页签打开（不丢我们站点），并防 opener 泄露
const defaultLink =
  mdRenderer.renderer.rules.link_open || ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts))
mdRenderer.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
  tokens[idx].attrSet('target', '_blank')
  tokens[idx].attrSet('rel', 'noopener noreferrer')
  return defaultLink(tokens, idx, opts, env, self)
}
// 图片免防盗链（no-referrer）+ 懒加载
const defaultImage =
  mdRenderer.renderer.rules.image || ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts))
mdRenderer.renderer.rules.image = (tokens, idx, opts, env, self) => {
  tokens[idx].attrSet('referrerpolicy', 'no-referrer')
  tokens[idx].attrSet('loading', 'lazy')
  return defaultImage(tokens, idx, opts, env, self)
}

export default defineEventHandler(async (event) => {
  const slug = String(getQuery(event).slug || '')
  const doc = getDocBySlug(slug)
  if (!doc) return { doc: null }
  return {
    doc: {
      title: doc.title,
      html: mdRenderer.render(doc.content),
      sourceUrl: doc.sourceUrl,
      translated: doc.translated,
      createdAt: doc.createdAt
    }
  }
})
