<template>
  <main ref="pageRoot">
    <!-- Hero：80vh 垂直居中 -->
    <section class="hero">
      <div class="hero-inner rise">
        <!-- 条纹贴纸背板（vivi 拼贴语言：accent 135° 条纹斜垫在头像右下） -->
        <div class="avatar-wrap">
          <img class="avatar" src="/avatar.jpg" alt="Real 的头像" width="112" height="112" />
        </div>
        <!-- 简短开场：只保留名字和一句行动提醒 -->
        <h1 class="hero-title">Hi, I'm <span class="hero-name">Real</span></h1>
        <p class="hero-sub">记住：最好的学习方式就是动手实践！</p>

        <!-- 身份标签：按参考稿做胶囊排 -->
        <div class="hero-tags">
          <span v-for="tag in profileTags" :key="tag" class="hero-tag">{{ tag }}</span>
        </div>

        <!-- 数据卡：文章数、Star 和 GitHub 身份 -->
        <div class="hero-cards">
          <NuxtLink class="hero-card" to="/blog">
            <span class="card-icon"><BookOpen /></span>
            <span class="card-body">
              <strong>{{ postCount ?? 0 }}</strong>
              <small>篇文章</small>
            </span>
          </NuxtLink>
          <a
            class="hero-card"
            href="https://github.com/real-lu"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span class="card-icon"><Star /></span>
            <span class="card-body">
              <strong>{{ githubStars?.stars ?? 0 }}</strong>
              <small>GitHub Star</small>
            </span>
          </a>
          <a
            class="hero-card"
            href="https://github.com/real-lu"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span class="card-icon">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
              </svg>
            </span>
            <span class="card-body">
              <strong>real-lu</strong>
              <small>GitHub</small>
            </span>
          </a>
        </div>

        <!-- 快捷入口：不新增占位链接，只保留真实可达入口 -->
        <div class="hero-actions">
          <a
            class="hero-action"
            href="https://github.com/real-lu"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
              <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
            </svg>
          </a>
          <button type="button" class="hero-action" aria-label="复制邮箱" @click="copyEmail()">
            <Mail />
          </button>
          <NuxtLink class="hero-action" to="/blog" aria-label="文章">
            <FileText />
          </NuxtLink>
        </div>
        <!-- 时间进度：今年/今天两条胶囊进度条（挂载后计算避免水合不一致，每秒走动） -->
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

    <!-- GitHub：过去一年贡献热力图（数据来自服务端聚合接口） -->
    <GithubHeatmap />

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
import WorkShowcase from '~/components/home/WorkShowcase.vue'
import GithubHeatmap from '~/components/home/GithubHeatmap.vue'
import { BookOpen, FileText, Mail, Star } from '@lucide/vue'
import { toast } from 'vue-sonner'

const pageRoot = ref<HTMLElement | null>(null)
useReveal(pageRoot)

const { data: posts } = await useAsyncData('home-posts', () =>
  queryCollection('blog').order('date', 'DESC').limit(4).all()
)
const { data: postCount } = await useAsyncData('home-count', () =>
  queryCollection('blog').count()
)
/** 首页身份标签与 GitHub 展示数据。 */
const profileTags = ['前端开发', 'AI 应用', '开源贡献者']
// GitHub Star 展示用户所有公开仓库的总和；接口内部做 10 分钟缓存。
const { data: githubStars } = await useAsyncData('github-stats', () =>
  $fetch<{ stars: number }>('/api/github/stats')
)
const contactEmail = 'noheui@163.com'

/** 复制邮箱到剪贴板，成功后提示。 */
async function copyEmail() {
  try {
    await navigator.clipboard.writeText(contactEmail)
    toast.success('已复制')
  } catch {
    toast.error('复制失败，请手动复制邮箱')
  }
}

/** 当日一言：服务端按日期缓存，一天一句 */
const { data: quote } = await useAsyncData('daily-quote', () =>
  $fetch('/api/daily/quote')
)

/** 时间进度：挂载后再算，避免 SSR 与客户端水合不一致；每秒走动 */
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
  }, 1000)
})
onUnmounted(() => {
  if (clock) clearInterval(clock)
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
  color: var(--accent);
}
/* 副标题：一句行动提醒 */
.hero-sub {
  color: var(--n-6);
  font-size: 14px;
  line-height: 1.5;
  font-weight: 600;
  letter-spacing: 0.04em;
  margin: 16px 0 0;
}

/* 身份标签：参考稿的亮色胶囊 */
.hero-tags {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 30px;
  flex-wrap: wrap;
}
.hero-tag {
  padding: 7px 16px;
  border-radius: var(--radius-pill);
  border: 1px solid color-mix(in srgb, var(--accent) 24%, transparent);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.25;
}

/* 数据卡：三列自适应，移动端收成单列 */
.hero-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
  width: min(860px, 100%);
  margin: 34px auto 0;
}
.hero-card {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 78px;
  padding: 16px 20px;
  border: 1px solid color-mix(in srgb, var(--n-5) 28%, transparent);
  border-radius: 14px;
  background: color-mix(in srgb, var(--n-2) 58%, transparent);
  transition: border-color var(--dur) var(--ease), background var(--dur) var(--ease), transform var(--dur) var(--ease);
}
.hero-card:hover {
  border-color: color-mix(in srgb, var(--accent) 42%, transparent);
  background: color-mix(in srgb, var(--accent-soft) 72%, transparent);
  transform: translateY(-2px);
}
.card-icon {
  display: grid;
  place-items: center;
  width: 28px;
  color: var(--accent);
}
.card-icon :deep(svg) {
  width: 24px;
  height: 24px;
}
.card-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.card-body strong {
  color: var(--n-10);
  font-size: 22px;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.card-body small {
  color: var(--n-6);
  font-size: 13px;
  line-height: 1;
}

/* 快捷入口：圆形玻璃按钮 */
.hero-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 30px;
}
.hero-action {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  color: var(--n-6);
  border: 1px solid color-mix(in srgb, var(--n-5) 24%, transparent);
  border-radius: 50%;
  background: color-mix(in srgb, var(--n-2) 52%, transparent);
  transition: color var(--dur) var(--ease), border-color var(--dur) var(--ease), background var(--dur) var(--ease);
}
.hero-action:hover {
  color: var(--accent);
  border-color: color-mix(in srgb, var(--accent) 36%, transparent);
  background: color-mix(in srgb, var(--accent-soft) 68%, transparent);
}
.hero-action :deep(svg) {
  width: 20px;
  height: 20px;
}

@media (max-width: 720px) {
  .hero-cards {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .hero-tag {
    padding: 6px 14px;
    font-size: 13px;
  }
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
