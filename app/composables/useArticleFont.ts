/**
 * 文章字号调节：根元素 --fs 变量 + localStorage 持久化。
 * 模块级存活计数：路由切换时新页先挂载、旧页后卸载，卸载时若仍有其他文章页存活则不清除变量，避免字号丢失。
 */
import { onMounted, onUnmounted, ref } from 'vue'
let aliveCount = 0

export function useArticleFont() {
  const KEY = 'article-font-scale'
  const STEPS = [0.85, 0.925, 1, 1.075, 1.15]
  const scale = ref(1)

  /** 应用某档：写 CSS 变量 + 持久化。 */
  function apply(v: number) {
    scale.value = v
    document.documentElement.style.setProperty('--fs', String(v))
    localStorage.setItem(KEY, String(v))
  }

  /** 步进一档并落盘生效。 */
  function step(dir: number) {
    const i = STEPS.indexOf(scale.value)
    const ni = Math.min(STEPS.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))
    apply(STEPS[ni])
  }

  /** 恢复默认档。 */
  function reset() {
    apply(1)
  }

  onMounted(() => {
    aliveCount++
    const saved = parseFloat(localStorage.getItem(KEY) || '')
    if (STEPS.includes(saved)) apply(saved)
  })

  onUnmounted(() => {
    aliveCount--
    if (aliveCount > 0) return // 还有别的文章页活着（路由切换新页已挂载），变量留给它
    document.documentElement.style.removeProperty('--fs')
  })

  return { scale, step, reset }
}
