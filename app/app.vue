<template>
  <div class="site-root">
    <TooltipProvider :delay-duration="300">
    <Toaster position="top-center" theme="system" :duration="4000" />
    <header class="site-header" :class="{ scrolled }">
      <div class="header-inner">
        <NuxtLink to="/" class="brand">Real</NuxtLink>
        <div class="header-right">
          <nav>
            <NuxtLink to="/">首页</NuxtLink>
            <NuxtLink to="/blog">文章</NuxtLink>
            <div class="tools-menu">
              <NuxtLink to="/tools">工具</NuxtLink>
              <div class="tools-panel">
                <NuxtLink
                  v-for="t in TOOLS"
                  :key="t.to"
                  :to="t.to"
                  class="tools-item"
                >
                  <span class="ti-name">{{ t.name }}</span>
                  <span class="ti-desc">{{ t.desc }}</span>
                </NuxtLink>
                <div class="tools-sep" aria-hidden="true" />
                <NuxtLink to="/tools" class="tools-item all">
                  <span class="ti-name">全部工具 →</span>
                </NuxtLink>
              </div>
            </div>
            <NuxtLink to="/about">关于</NuxtLink>
          </nav>
          <span class="header-hairline" aria-hidden="true" />
          <NuxtLink v-if="!loggedIn" to="/login" class="header-login">登录</NuxtLink>
          <button v-else type="button" class="header-login" @click="logout">登出</button>
          <img class="header-side" src="/avatar.jpg" alt="Real 的头像" width="32" height="32" />
        </div>
      </div>
    </header>
    <NuxtRouteAnnouncer />
    <NuxtPage />
    <footer class="site-footer">
      <div class="footer-wrap">
        <!-- 页脚面板：与全站卡片同一语言（n-2 面 + 2px ink 边框 + 硬投影） -->
        <div class="blueprint-panel footer-panel">
          <div class="footer-top">
            <span class="footer-name">Real</span>
            <span class="footer-motto">Stay hungry. Stay foolish.</span>
            <span class="footer-copy">© {{ year }} Real · {{ today }}</span>
          </div>
          <div class="footer-hairline" />
          <div class="footer-grid">
            <div class="footer-col">
              <p class="footer-col-title"><span>01</span> 工具</p>
              <div class="footer-links">
                <NuxtLink v-for="t in TOOLS" :key="t.to" :to="t.to">{{ t.name }}</NuxtLink>
              </div>
            </div>
            <div class="footer-col">
              <p class="footer-col-title"><span>02</span> 署名</p>
              <span class="footer-days">已运行 {{ days }} 天 · 冬藏万物</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
    </TooltipProvider>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { navigateTo, useHead, useUserSession } from '#imports'
import { siteRunDays } from '~/utils/site'
import { TOOLS } from '~/utils/tools'
// 登录状态：全站顶栏显示登录 / 登出入口
const { loggedIn, clear: clearSession } = useUserSession()

/** 登出：清服务端状态后回首页。 */
async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clearSession()
  await navigateTo('/', { replace: true })
}

const scrolled = ref(false)
onMounted(() => {
  const onScroll = () => (scrolled.value = window.scrollY > 8)
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  onUnmounted(() => window.removeEventListener('scroll', onScroll))
  // 呼吸式进场只在首次访问播放（标记需在挂载后写入，读取在 head 内联脚本完成）
  try {
    sessionStorage.setItem('seen', '1')
  } catch {}
})

const days = siteRunDays()
const year = new Date().getFullYear()
const now = new Date()
const today = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(
  now.getDate()
).padStart(2, '0')}`

// 首帧前判断是否再次访问，避免进场动画闪一下再消失
useHead({
  // 标题模板：子页面「xxx · Real」，首页只显示「Real」。写在 nuxt.config 里不生效，必须放在这里
  titleTemplate: title => (title && title !== 'Real' ? `${title} · Real` : 'Real'),
  script: [
    {
      innerHTML: `try{if(sessionStorage.getItem('seen'))document.documentElement.classList.add('seen')}catch(e){}`
    }
  ]
})
</script>

<style scoped>
.header-right {
  display: flex;
  align-items: center;
  gap: 22px;
}
/* 工具 hover 下拉：纯 CSS（hover + focus-visible），移动端 tap 直接跳列表页 */
.tools-menu {
  position: relative;
  display: flex;
  align-items: stretch;
}
.tools-panel {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  display: flex;
  flex-direction: column;
  min-width: 300px;
  padding: 6px;
  background: var(--n-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-whisper);
  opacity: 0;
  visibility: hidden;
  transform: translateY(4px);
  transition:
    opacity var(--dur) var(--ease),
    transform var(--dur) var(--ease),
    visibility var(--dur);
  z-index: 60;
}
/* 触屏无 hover：面板直接不渲染，tap 走链接导航（规避 sticky hover 挂面板） */
@media (hover: none) {
  .tools-panel {
    display: none;
  }
}
/* 填充链接到面板的 8px 间隙，避免 hover 中途丢失 */
.tools-panel::before {
  content: '';
  position: absolute;
  top: -8px;
  right: 0;
  left: 0;
  height: 8px;
}
.tools-menu:hover .tools-panel,
.tools-menu:has(:focus-visible) .tools-panel {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}
/* 覆盖全局 nav a 的胶囊底色与间距，改用下拉行样式 */
.tools-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px !important;
  border-radius: var(--radius-sm) !important;
  background: transparent !important;
}
.tools-item:hover {
  background: var(--n-2) !important;
}
/* 覆盖全局 active 的波浪下划线（下拉内只做文字高亮） */
.tools-item.router-link-active::after {
  display: none;
}
.tools-item.router-link-active .ti-name {
  color: var(--accent);
}
.ti-name {
  font-size: 13px;
  line-height: 1.5;
  color: var(--n-10);
}
.ti-desc {
  overflow: hidden;
  max-width: 270px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--n-6);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tools-sep {
  height: 1px;
  margin: 5px 10px;
  background: var(--border);
}
/* 发丝竖线（innei paper-hairline：h-7 + border-l + pl-[22px] 的等价实现） */
.header-hairline {
  height: 28px;
  border-left: 1px solid var(--border);
  margin-left: 0;
}
.header-side {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.06);
}
@media (prefers-color-scheme: dark) {
  .header-side {
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
  }
}

/* 页脚容器对齐 innei：max-w-7xl + px-8 */
.footer-wrap {
  max-width: var(--w-header);
  margin: 72px auto 0;
  padding: 0 32px 40px;
}
.footer-top {
  display: flex;
  align-items: baseline;
  gap: 14px;
  flex-wrap: wrap;
}
.footer-copy {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.02em;
  color: var(--n-6);
}
.footer-name {
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--n-10);
}
.footer-motto {
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 13px;
  line-height: 1.54;
  color: var(--n-7);
}
.footer-hairline {
  border-top: 1px solid var(--border);
  margin: 16px 0;
}
.footer-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 24px;
}
.footer-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
/* 工具链接横排：省掉竖排四行的高度 */
.footer-links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
}
.footer-col-title {
  margin: 0 0 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.4;
  letter-spacing: 0.02em;
  color: var(--n-6);
}
.footer-col-title span {
  margin-right: 6px;
  color: var(--n-5);
}
.footer-col a {
  font-size: 13px;
  line-height: 1.57;
  color: var(--n-8);
  transition: color var(--dur) var(--ease);
}
.footer-col a:hover { color: var(--n-10); }
.footer-days {
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-7);
}
</style>
