/**
 * 文章页增强（innei 实测结构的轻量实现）：
 * - 提取 h2/h3 生成 TOC（sticky 样式由页面承担，此处负责数据 + scrollspy）
 * - 给 pre 代码块注入头部（语言名 + Copy 按钮，对齐 yohaku-code）
 */
import { onUnmounted, ref } from 'vue'
export interface TocItem {
  id: string
  text: string
  depth: 2 | 3
}

export function useArticleEnhance() {
  const toc = ref<TocItem[]>([])
  const activeId = ref('')
  let io: IntersectionObserver | null = null

  onUnmounted(() => io?.disconnect())

  // 中文/英文标题转 url 安全的 slug（作为锚点 id）
  const slug = (text: string) =>
    text
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^\w\u4e00-\u9fa5-]/g, '') || 'sec'

  // 对指定容器做三项增强：生成 TOC 数据、挂 scrollspy、包裹代码块头部
  const enhance = (rootSelector: string) => {
    const root = document.querySelector(rootSelector)
    if (!root) return

    // 1. TOC：收集标题（缺 id 的补一个 slug）
    const heads = [...root.querySelectorAll('h2, h3')] as HTMLHeadingElement[]
    toc.value = heads.map((h) => {
      if (!h.id) h.id = slug(h.textContent ?? '')
      return { id: h.id, text: h.textContent?.trim() ?? '', depth: h.tagName === 'H2' ? 2 : 3 }
    })

    // 2. scrollspy：视口上缘命中即高亮
    if (heads.length) {
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) activeId.value = e.target.id
          }
        },
        { rootMargin: '-80px 0px -70% 0px' }
      )
      heads.forEach((h) => io!.observe(h))
    }

    // 3. 代码块头部：语言名 + Copy
    root.querySelectorAll('pre').forEach((pre) => {
      if (pre.parentElement?.classList.contains('code-block')) return
      const code = pre.querySelector('code')
      const lang = code?.className.match(/language-([\w-]+)/)?.[1] ?? 'code'
      const wrap = document.createElement('div')
      wrap.className = 'code-block'
      const head = document.createElement('div')
      head.className = 'code-block-head'
      const langEl = document.createElement('span')
      langEl.className = 'code-block-lang'
      langEl.textContent = lang
      const btn = document.createElement('button')
      btn.className = 'code-block-copy'
      btn.type = 'button'
      btn.textContent = 'Copy'
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(code?.textContent ?? '')
          btn.textContent = 'Copied'
          setTimeout(() => (btn.textContent = 'Copy'), 1500)
        } catch {}
      })
      head.append(langEl, btn)
      pre.replaceWith(wrap)
      wrap.append(head, pre)
    })
  }

  return { toc, activeId, enhance }
}
