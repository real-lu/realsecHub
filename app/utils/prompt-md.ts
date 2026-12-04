/**
 * 提示词 Markdown 渲染：markdown-it + DOMPurify 消毒。
 * 注册 {{变量}} 内联规则 → <code class="prompt-var">，占位符高亮且天然防注入。
 */

import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'

let md: MarkdownIt | null = null

/** 惰性初始化渲染器（注册 {{变量}} 内联规则，置于 text 前避免吞占位符）。 */
function getRenderer(): MarkdownIt {
  if (md) return md
  md = new MarkdownIt({ breaks: true, linkify: true })
  md.inline.ruler.before('text', 'prompt_var', (state, silent) => {
    const src = state.src
    const pos = state.pos
    if (src.charCodeAt(pos) !== 0x7b /* { */ || src.charCodeAt(pos + 1) !== 0x7b) return false
    const end = src.indexOf('}}', pos + 2)
    if (end === -1) return false
    const name = src.slice(pos + 2, end).trim()
    // 空；含花括号（嵌套/跨段）不处理，交回 text 规则原样输出
    if (!name || /[{}}]/.test(name)) return false
    if (!silent) {
      const token = state.push('code_inline', 'code', 0)
      token.content = `{{${name}}}`
      token.attrSet('class', 'prompt-var')
    }
    state.pos = end + 2
    return true
  })
  return md
}

/** 提示词正文 → 消毒后的 HTML（渲染视图直接 v-html）。 */
export function renderPrompt(src: string): string {
  return DOMPurify.sanitize(getRenderer().render(src))
}
