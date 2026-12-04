import { ref, type Ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'

/** 滚动激活：元素进入视口一次性置 true（进场与 Demo 动画挂激活态下播放，离屏零成本）。 */
export function useScrollActive(root: Ref<HTMLElement | null>, threshold = 0.2) {
  const isActive = ref(false)
  const { stop } = useIntersectionObserver(
    root,
    ([entry]) => {
      if (entry?.isIntersecting) {
        isActive.value = true
        stop()
      }
    },
    { threshold }
  )
  return { isActive }
}
