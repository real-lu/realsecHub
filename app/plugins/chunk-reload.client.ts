/**
 * Chunk 加载失败自动刷新（client-only）。
 * 场景：部署新版本后，开着的旧标签页 SPA 导航会请求已被删除的旧 chunk
 * → 样式错乱甚至白屏。侦测到路由动态 import 失败 / Vite 预载失败时自动整页刷新一次。
 * 防循环：sessionStorage 标记 + 刷新后若立即再失败（导航都成功不了）不再自动刷；
 * 一旦导航成功即清除标记，下次部署跨版本仍能自动恢复。
 */
import { defineNuxtPlugin } from '#imports'
export default defineNuxtPlugin((nuxtApp) => {
  const KEY = 'chunk-reload-attempted'
  const router = nuxtApp.$router as { onError: (cb: (e: Error) => void) => void; afterEach: (cb: () => void) => void }

  let attempted = false
  try {
    attempted = sessionStorage.getItem(KEY) === '1'
  } catch {
    /* 无痕/隐私模式取不到，按未试过处理 */
  }

  const mark = () => {
    attempted = true
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* 存不了就靠本次会话变量兜底 */
    }
  }

  /** 看起来是「模块加载失败」类错误才刷新（避免把业务错误误刷成死循环）。 */
  const isChunkError = (msg: string) =>
    /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|preload failed/i.test(
      msg
    )

  router.onError((error) => {
    const msg = String(error?.message || '')
    if (isChunkError(msg)) {
      if (attempted) {
        console.warn('[chunk-reload] 已自动刷新过一次仍失败，请手动硬刷新（Cmd+Shift+R）')
        return
      }
      mark()
      location.reload()
    }
  })

  // 导航成功即解除防循环标记：下次跨版本部署仍可自动恢复。
  // 但刷新后的首次路由解析（初始挂载）不算「导航成功」——否则标记会被立刻清掉，防循环失效
  let booted = false
  router.afterEach(() => {
    if (!booted) {
      booted = true
      return
    }
    attempted = false
    try {
      sessionStorage.removeItem(KEY)
    } catch {
      /* 忽略 */
    }
  })

  // Vite 预载失败（module preload 命中 404 时派发）
  window.addEventListener('vite:preloadError', (e) => {
    e.preventDefault()
    if (attempted) {
      console.warn('[chunk-reload] 已自动刷新过一次仍失败，请手动硬刷新（Cmd+Shift+R）')
      return
    }
    mark()
    location.reload()
  })
})
