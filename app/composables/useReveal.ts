/**
 * 滚动渐显：观察容器内全部 .reveal 元素，进入视口时加 .reveal-in（一次性，离屏不回退）。
 * 元素在调用时刻快照，之后动态插入的节点不追新（列表场景在数据到达后再调用即可）。
 */
import { type Ref, onMounted, onUnmounted } from 'vue'
export function useReveal(root: Ref<HTMLElement | null>) {
  onMounted(() => {
    const els = root.value?.querySelectorAll<HTMLElement>('.reveal:not(.reveal-in)') ?? []
    if (!els.length) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            ;(e.target as HTMLElement).classList.add('reveal-in')
            io.unobserve(e.target)
          }
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
    )
    els.forEach((el) => io.observe(el))
    onUnmounted(() => io.disconnect())
  })
}
