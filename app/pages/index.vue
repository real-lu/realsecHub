<template>
  <main ref="pageRoot">
    <!-- Hero：80vh 垂直居中 -->
    <section class="hero">
      <div class="hero-inner rise">
        <!-- 条纹贴纸背板（vivi 拼贴语言：accent 135° 条纹斜垫在头像右下） -->
        <div class="avatar-wrap">
          <img class="avatar" src="/avatar.jpg" alt="Real 的头像" width="112" height="112" />
        </div>
        <!-- 标题说人（vivi 式身份轮播，三个等长短语不抖宽），副标题说这里放什么 -->
        <h1 class="hero-title">
          <span class="hero-name">Real</span>，一个
          <Transition name="hero-swap" mode="out-in">
            <span :key="identityIdx" class="hero-identity">{{ identities[identityIdx] }}</span>
          </Transition>
        </h1>
        <p class="hero-sub">
          把学到的方法、好用的提示词、冒出来的灵感，都放在这里。
        </p>
        <!-- 统计行（innei 实测：caption 档 + tabular-nums） -->
        <div class="hero-stats">
          {{ postCount ?? 0 }} 篇文章 · 已运行 {{ days }} 天
        </div>
        <!-- 时间进度：今年/今天两条胶囊进度条（挂载后计算避免水合不一致，60 秒走动） -->
        <div v-if="timeReady" class="hero-time">
          <div class="ht-row">
            <span class="ht-label">今年 · 第 {{ dayOfYear }}/{{ daysInYear }} 天 · {{ yearPct }}%</span>
            <span class="ht-bar"><span class="ht-fill" :style="{ width: yearPct + '%' }" /></span>
          </div>
          <div class="ht-row">
            <span class="ht-label">今天 · {{ dayPct }}%</span>
            <span class="ht-bar"><span class="ht-fill" :style="{ width: dayPct + '%' }" /></span>
          </div>
        </div>
      </div>
    </section>

    <!-- 工具橱窗：编号叙事 + 演示舞台（滚动激活进场） -->
    <WorkShowcase />

    <!-- 最近文章：区块编号 + 衬线标题 + 编号行（宽幅，列表限宽还原 innei 1.6fr 左列） -->
    <section class="container-wide block reveal">
      <div class="writing-col">
        <div class="block-head">
          <div class="block-head-left">
            <span class="block-index">02</span>
            <h2 class="serif-title">Writing</h2>
          </div>
          <NuxtLink to="/blog" class="more">查看全部 →</NuxtLink>
        </div>
      <div v-if="posts?.length" class="timeline">
        <span class="tl-rail" aria-hidden="true" />
        <span class="tl-progress" aria-hidden="true" />
        <ul class="tl-list">
          <li v-for="(p, i) in posts" :key="p.path" class="tl-item" :class="{ 'tl-featured': i === 0 }">
            <span class="tl-index" :class="{ 'tl-first': i === 0 }">
              {{ String(i + 1).padStart(2, '0') }}
            </span>
            <NuxtLink :to="p.path" class="post-row">
              <span class="post-row-main">
                <h3 class="post-title" :class="{ 'post-title-featured': i === 0 }">
                  {{ p.title }}
                </h3>
                <span class="row-kind">原创</span>
              </span>
              <span class="post-date">{{ ago(p.date) }}</span>
            </NuxtLink>
          </li>
        </ul>
      </div>
      <p v-else class="empty-hint">✍️ 还没有文章，第一篇正在路上。</p>
      </div>
    </section>

    <!-- 此刻：当日一言（批次 B/C 的音乐与 GitHub 热力后续并入本区块） -->
    <section class="container-wide block reveal">
      <div class="block-head">
        <div class="block-head-left">
          <span class="block-index">03</span>
          <h2 class="serif-title">此刻</h2>
        </div>
      </div>
      <figure class="d-quote">
        <blockquote class="q-text">「{{ quote?.text }}」</blockquote>
        <figcaption class="q-meta">—— {{ quote?.fromWho && quote?.fromWho !== quote?.from ? quote.fromWho + ' · ' : '' }}《{{ quote?.from }}》</figcaption>
      </figure>
    </section>

    <!-- 问候区（冬化问候的对应物） -->
    <section class="container-wide greeting reveal">
      <h2 class="greeting-title">冬安</h2>
      <p class="greeting-sub">
        Welcome to write · 留个印 <span class="greeting-heart">♥</span>
      </p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { queryCollection, useAsyncData } from '#imports'
import { useReveal } from '~/composables/useReveal'
import { siteRunDays } from '~/utils/site'
import WorkShowcase from '~/components/home/WorkShowcase.vue'

const pageRoot = ref<HTMLElement | null>(null)
useReveal(pageRoot)

const { data: posts } = await useAsyncData('home-posts', () =>
  queryCollection('blog').order('date', 'DESC').limit(4).all()
)
const { data: postCount } = await useAsyncData('home-count', () =>
  queryCollection('blog').count()
)
const days = siteRunDays()

/** 身份轮播词：三个等长短语轮换，避免切换时宽度抖动 */
const identities = ['造工具的人', '攒经验的人', '写东西的人']
const identityIdx = ref(0)
let identityTimer: ReturnType<typeof setInterval> | null = null

/** 当日一言：服务端按日期缓存，一天一句 */
const { data: quote } = await useAsyncData('daily-quote', () =>
  $fetch('/api/daily/quote')
)

/** 时间进度：挂载后再算，避免 SSR 与客户端水合不一致；每 60 秒走动 */
const timeReady = ref(false)
const now = ref(new Date())
let clock: ReturnType<typeof setInterval> | null = null

const dayOfYear = computed(() => {
  const start = new Date(now.value.getFullYear(), 0, 1).getTime()
  return Math.floor((now.value.getTime() - start) / 86400000) + 1
})
const daysInYear = computed(() => {
  const y = now.value.getFullYear()
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365
})
const yearPct = computed(() => ((dayOfYear.value / daysInYear.value) * 100).toFixed(2))
const dayPct = computed(() => {
  const d = now.value
  return ((d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 864).toFixed(2)
})

onMounted(() => {
  now.value = new Date()
  timeReady.value = true
  clock = setInterval(() => {
    now.value = new Date()
  }, 60000)
  // 系统开了「减少动态效果」就不轮播
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    identityTimer = setInterval(() => {
      identityIdx.value = (identityIdx.value + 1) % identities.length
    }, 2800)
  }
})
onUnmounted(() => {
  if (clock) clearInterval(clock)
  if (identityTimer) clearInterval(identityTimer)
})

// innei 式相对时间
function ago(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const d = Math.floor(diff / 86400000)
  if (d <= 0) return '今天'
  if (d < 7) return `${d} 天前`
  if (d < 30) return `${Math.floor(d / 7)} 周前`
  return `${Math.floor(d / 30)} 个月前`
}
</script>

<style scoped>
/* Hero */
.hero {
  position: relative;
  min-height: 80vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  overflow: hidden;
  padding: 60px 24px 40px;
}
.hero-inner {
  position: relative;
}
/* 头像：圆形 + 条纹贴纸背板（vivi 拼贴语言） */
.avatar-wrap {
  position: relative;
  width: 112px;
  margin: 0 auto 36px;
}
.avatar-wrap::before {
  content: "";
  position: absolute;
  width: 96px;
  height: 96px;
  right: -26px;
  bottom: -16px;
  border: 2px solid var(--ink);
  border-radius: var(--radius-lg);
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--accent) 72%, transparent) 0 9px,
    color-mix(in srgb, var(--accent-hover) 72%, transparent) 9px 18px
  );
  transform: rotate(6deg);
  box-shadow: var(--shadow-whisper);
}
.avatar {
  width: 112px;
  height: 112px;
  border-radius: 50%;
  object-fit: cover;
  position: relative;
  margin: 0;
  display: block;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.06);
}
@media (prefers-color-scheme: dark) {
  .avatar {
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
  }
}
.hero-title {
  font-family: var(--font-serif);
  font-size: 44px;
  font-weight: 900;
  line-height: 1.22;
  letter-spacing: -0.02em;
  color: var(--n-10);
  margin: 0;
}
/* 名字：accent + 霜光（innei 实测结构） */
.hero-name {
  font-family: var(--font-serif);
  color: var(--accent);
  font-weight: 900;
  letter-spacing: -0.035em;
  text-shadow: 0 0 26px color-mix(in srgb, var(--accent) 45%, transparent);
}
/* 身份轮播词：inline-block 才能做位移过渡 */
.hero-identity {
  display: inline-block;
}
.hero-swap-enter-active,
.hero-swap-leave-active {
  transition: opacity var(--dur) var(--ease), transform var(--dur) var(--ease);
}
.hero-swap-enter-from { opacity: 0; transform: translateY(6px); }
.hero-swap-leave-to { opacity: 0; transform: translateY(-6px); }
/* 副标题：tagline 化（innei 实测 caption/label 档 + 大字距） */
.hero-sub {
  color: var(--n-6);
  font-size: 12px;
  line-height: 1.5;
  letter-spacing: 0.18em;
  margin: 18px 0 0;
}
/* 统计行 */
.hero-stats {
  margin-top: 14px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-6);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
}
/* 时间进度：mono caption + 2px 细条（宽度更新为数据跳变，不做过渡动画） */
.hero-time {
  width: 240px;
  margin: 18px auto 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ht-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.ht-label {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--n-6);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ht-bar {
  flex: 1;
  height: 12px;
  border: 2px solid var(--ink);
  border-radius: var(--radius);
  background: var(--n-1);
  overflow: hidden;
}
.ht-fill {
  display: block;
  height: 100%;
  background: var(--accent);
}

/* 区块 */
.block {
  padding: 30px 24px 10px;
}
/* 写作列限宽（还原 innei lg:grid-cols-[1.6fr_1fr] 的左列宽度感） */
.writing-col {
  max-width: 840px;
}
.block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 22px;
}
/* 区块编号：brutalist chip（白底 2px ink 边 + 硬投影小方标） */
.block-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.block-index {
  display: inline-block;
  padding: 2px 8px;
  border: 2px solid var(--ink);
  border-radius: var(--radius);
  box-shadow: var(--shadow-whisper);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--n-10);
  background: var(--n-1);
  font-variant-numeric: tabular-nums;
}
/* 空状态：温和提示 + 一点温度 */
.empty-hint {
  margin: 8px 0;
  font-size: 13px;
  color: var(--n-6);
}
.more {
  font-size: 13px;
  color: var(--n-6);
  transition: color var(--dur) var(--ease);
}
.more:hover { color: var(--accent); }

/* 文章列表 */
.post-title {
  font-family: var(--font-serif);
  font-size: 15px;
  font-weight: 400;
  color: var(--n-9);
  margin: 0;
  transition: color var(--dur) var(--ease);
}
.post-title-featured {
  font-size: 16px;
  color: var(--n-10);
}
.post-row:hover .post-title { color: var(--accent); }
.post-date {
  color: var(--n-6);
  font-size: 12px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
/* 首篇文章：反色强调卡（brutalism 高对比点缀，深色下自动白底反色） */
.tl-featured {
  margin: 4px 0 14px;
  padding: 14px 16px 14px 44px;
  background: var(--n-10);
  border: 2px solid var(--ink);
  border-radius: var(--radius);
  box-shadow: var(--shadow-whisper);
}
.tl-featured .tl-index {
  background: var(--n-10);
  color: var(--accent);
  font-weight: 700;
}
.tl-featured .post-title {
  color: var(--n-1);
  font-size: 16px;
  font-weight: 700;
}
.tl-featured .post-date,
.tl-featured .row-kind {
  color: var(--n-6);
}

/* 此刻区块：当日引文 */
.d-quote {
  margin: 0;
  max-width: 640px;
}
.q-text {
  font-family: var(--font-serif);
  font-size: 18px;
  font-weight: 400;
  line-height: 1.8;
  color: var(--n-9);
  margin: 0;
}
.q-meta {
  margin-top: 12px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.02em;
  color: var(--n-6);
  font-variant-numeric: tabular-nums;
}

/* 问候区（innei greeting section 的冬化版） */
.greeting {
  padding: 96px 24px 32px;
  text-align: center;
}
.greeting-title {
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 400;
  letter-spacing: 2px;
  color: var(--n-7);
  margin: 0;
}
.greeting-sub {
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.54;
  color: var(--n-6);
}
.greeting-heart {
  color: var(--error);
}
</style>
