<template>
  <main class="about-page">
    <div class="about-backdrop" aria-hidden="true" />
    <div class="about-hero">
      <span class="ghost-name" aria-hidden="true">Real</span>

      <section class="profile-card about-panel">
        <span class="panel-ghost" aria-hidden="true">Real</span>
        <img class="profile-avatar" src="/avatar.jpg" alt="Real 的头像" width="84" height="84" />
        <div class="profile-main">
          <h1 class="profile-name">Real</h1>
          <p class="profile-role">前端开发 → Agent 应用开发工程师</p>
          <p class="profile-period">03 年 · 转型进行中</p>
          <div class="profile-actions">
            <button type="button" class="contact-pill" @click="copyEmail()">
              <Mail class="contact-icon" />
              {{ contactEmail }}
            </button>
            <a
              class="contact-pill github-pill"
              href="https://github.com/real-lu"
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
              </svg>
              GitHub
            </a>
          </div>
        </div>
      </section>
    </div>

    <section class="intro-panel about-panel">
      <p class="section-label">自我介绍</p>
      <h2 class="intro-title">你好，我是 Real。</h2>
      <p>我是 Real，03 年，前端出身，现在正在往 Agent 应用开发工程师的方向走。</p>
      <p>之前更熟悉 Vue / Nuxt 的前端开发，现在也在补 React / Next.js；同时对 Agent 编排、模型调用、流式体验这些东西很感兴趣。</p>
      <p>比起只停在概念上，我更喜欢动手把一个想法做成真正能跑的东西，再在真实使用里一点点改细节。</p>
      <p>这里会记录我的学习、实践和阶段性答案，慢慢写，持续更新。</p>
    </section>

    <div class="section-heading">
      <p class="section-label">技能</p>
    </div>
    <section class="skills-panel about-panel">
      <div v-for="group in skillGroups" :key="group.title" class="skill-column">
        <h3 class="skill-title">{{ group.title }}</h3>
        <div class="skill-tags">
          <span v-for="skill in group.items" :key="skill" class="skill-tag">{{ skill }}</span>
        </div>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { useHead } from '#imports'
import { Mail } from '@lucide/vue'
import { toast } from 'vue-sonner'

const contactEmail = 'noheui@163.com'

const skillGroups = [
  { title: '语言与框架', items: ['TypeScript', 'Vue', 'Nuxt', 'React', 'Next.js', 'Tailwind CSS'] },
  { title: '工程化', items: ['Vite', 'pnpm', 'Git / PR 流程', 'ESLint / Prettier', 'CI/CD', 'Docker'] },
  { title: '大模型前端', items: ['LangChain', 'LangGraph', '提示词工程', 'SSE 流式链路'] },
  { title: '数据与存储', items: ['SQLite', 'Node.js API'] }
]

/** 复制联系邮箱到剪贴板，成功后轻提示。 */
async function copyEmail() {
  try {
    await navigator.clipboard.writeText(contactEmail)
    toast.success('已复制')
  } catch {
    toast.error('复制失败，请手动复制邮箱')
  }
}

useHead({ title: '关于' })
</script>

<style scoped>
/* About 页采用参考结构：顶部大字 + 身份卡 + 简介面板 + 四列技能面板。 */
.about-page {
  position: relative;
  width: 100%;
  padding-bottom: 24px;
}

/* 毛玻璃必须有可模糊的底层：三团主题色光斑透过面板，避免面板后是纯色导致效果不可见。 */
.about-backdrop {
  position: absolute;
  inset: 0;
  z-index: -2;
  pointer-events: none;
  background:
    radial-gradient(560px 440px at 16% 6%, color-mix(in srgb, var(--accent) 32%, transparent), transparent 70%),
    radial-gradient(680px 560px at 84% 34%, color-mix(in srgb, var(--info) 24%, transparent), transparent 72%),
    radial-gradient(620px 520px at 46% 84%, color-mix(in srgb, var(--accent-hover) 26%, transparent), transparent 74%);
}

.about-hero {
  position: relative;
  max-width: 1120px;
  margin: 0 auto;
  --ghost-size: clamp(58px, 9vw, 92px);
  --hero-offset: 94px;
  --ghost-offset: 0px;
  padding: var(--hero-offset) 24px 0;
}

/* 三块面板共用同一宽度和毛玻璃语言，避免身份卡 / 简介 / 技能区各自对齐。 */
.about-panel {
  width: min(1072px, calc(100% - 48px));
  margin-inline: auto;
  position: relative;
  z-index: 1;
  border: 1px solid color-mix(in srgb, var(--n-4) 88%, transparent);
  border-radius: 16px;
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--n-1) 54%, transparent),
    color-mix(in srgb, var(--n-1) 34%, transparent)
  );
  backdrop-filter: blur(26px) saturate(1.18);
  -webkit-backdrop-filter: blur(26px) saturate(1.18);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--n-1) 48%, transparent);
}

.ghost-name {
  position: absolute;
  top: var(--ghost-offset);
  left: 28px;
  z-index: -1;
  font-family: var(--font-serif);
  font-size: var(--ghost-size);
  font-weight: 700;
  line-height: 1.57;
  color: var(--n-10);
  opacity: 0.08;
  pointer-events: none;
}

/* 玻璃面板内的同位剪影：让上方 Real 被盖住的部分以“落影”形式延续，而不是被磨掉。 */
.panel-ghost {
  position: absolute;
  top: calc(var(--hero-offset) * -1 + var(--ghost-offset));
  left: 4px;
  z-index: 0;
  font-family: var(--font-serif);
  font-size: var(--ghost-size);
  font-weight: 700;
  line-height: 1.57;
  color: color-mix(in srgb, var(--accent) 22%, var(--n-10));
  opacity: 0.22;
  pointer-events: none;
}

.profile-card {
  display: flex;
  align-items: flex-start;
  gap: 28px;
  padding: 34px 38px;
  overflow: hidden;
  /* 外层 hero 已有 24px 边距，身份卡不能再重复扣一次，否则三块面板宽度不一致。 */
  width: min(1072px, 100%);
}

.profile-avatar {
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  width: 84px;
  height: 84px;
  border-radius: 50%;
  object-fit: cover;
}

.profile-main {
  position: relative;
  z-index: 1;
  min-width: 0;
}

.profile-name {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 34px;
  font-weight: 800;
  color: var(--n-10);
}

.profile-role,
.profile-period {
  margin: 10px 0 0;
  color: var(--n-6);
  font-size: 14px;
  line-height: 1.6;
}

.profile-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}

.contact-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 13px;
  border: 1px solid var(--n-4);
  border-radius: var(--radius-pill);
  background: var(--n-2);
  color: var(--n-9);
  font-size: 12.5px;
  line-height: 1.2;
  font-family: inherit;
  cursor: pointer;
  transition: border-color var(--dur) var(--ease), background var(--dur) var(--ease), color var(--dur) var(--ease);
}

.contact-pill:hover {
  border-color: color-mix(in srgb, var(--accent) 36%, transparent);
  background: var(--accent-soft);
  color: var(--accent);
}

.github-pill {
  background: var(--accent);
  border-color: transparent;
  color: var(--n-1);
  font-weight: 600;
}

.contact-icon {
  width: 15px;
  height: 15px;
}

.github-pill svg {
  width: 15px;
  height: 15px;
}

.intro-panel {
  margin: 28px auto 0;
  padding: 54px 64px;
}

.section-label {
  margin: 0;
  color: var(--n-6);
  font-size: 13px;
  letter-spacing: 0.04em;
}

.intro-title {
  margin: 24px 0 28px;
  color: var(--n-10);
  font-size: 26px;
  font-weight: 700;
}

.intro-panel p:not(.section-label) {
  max-width: 860px;
  margin: 0 0 18px;
  color: var(--n-8);
  font-size: 16px;
  line-height: 1.8;
}

.section-heading {
  width: min(1072px, calc(100% - 48px));
  margin: 40px auto 12px;
  padding: 0 24px;
}

.skills-panel {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 0 auto;
  padding: 26px;
}

.skill-column {
  min-width: 0;
}

.skill-title {
  margin: 0 0 16px;
  color: var(--n-10);
  font-size: 15px;
  font-weight: 700;
}

.skill-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.skill-tag {
  padding: 7px 13px;
  border: 1px solid color-mix(in srgb, var(--n-5) 82%, transparent);
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--n-1) 74%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--n-1) 42%, transparent);
  color: var(--n-9);
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
}

@media (prefers-color-scheme: dark) {
  .skill-tag {
    border-color: color-mix(in srgb, var(--n-5) 76%, transparent);
    background: color-mix(in srgb, var(--n-2) 52%, transparent);
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--n-9) 10%, transparent);
    color: var(--n-8);
  }
}

@media (max-width: 900px) {
  .profile-card,
  .intro-panel,
  .skills-panel {
    padding-left: 24px;
    padding-right: 24px;
  }

  .skills-panel {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 28px;
  }
}

@media (max-width: 620px) {
  .about-hero {
    --hero-offset: 66px;
    padding-top: var(--hero-offset);
  }

  .profile-card {
    align-items: flex-start;
    flex-direction: column;
    gap: 20px;
  }

  .skills-panel {
    grid-template-columns: 1fr;
  }
}

@media (prefers-color-scheme: dark) {
  .about-backdrop {
    background:
      radial-gradient(600px 480px at 18% 8%, color-mix(in srgb, var(--accent) 24%, transparent), transparent 72%),
      radial-gradient(720px 600px at 82% 36%, color-mix(in srgb, var(--info) 19%, transparent), transparent 74%),
      radial-gradient(640px 540px at 48% 86%, color-mix(in srgb, var(--accent-hover) 22%, transparent), transparent 76%);
  }

  .about-panel {
    background: linear-gradient(
      135deg,
      color-mix(in srgb, var(--n-1) 46%, transparent),
      color-mix(in srgb, var(--n-1) 28%, transparent)
    );
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--n-9) 18%, transparent);
  }

  .panel-ghost {
    color: color-mix(in srgb, var(--accent) 30%, var(--n-10));
    opacity: 0.18;
  }
}
</style>
