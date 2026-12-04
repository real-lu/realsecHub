<template>
  <main class="container-wide rise" style="padding: 56px 24px 40px">
    <span class="eyebrow">Toolbox</span>
    <h1 class="page-title">工具</h1>
    <p class="page-sub">一工具一路由。纯前端工具直接写页面；AI 工具走 server/api，密钥不出服务端。</p>
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 18px">
      <NuxtLink v-for="t in tools" :key="t.to" :to="t.to" style="display: block">
        <Card class="tool-card gap-0 p-4">
          <div style="display: flex; align-items: center; gap: 10px">
            <span class="tool-name">{{ t.name }}</span>
            <Badge variant="outline" :class="{ 'badge-ai': t.ai }">{{ t.kind }}</Badge>
          </div>
          <div class="tool-desc">{{ t.desc }}</div>
        </Card>
      </NuxtLink>
    </div>
  </main>
</template>

<script setup lang="ts">
import { useHead } from '#imports'
import { TOOLS } from '~/utils/tools'
useHead({ title: '工具箱' })
/** 工具清单来自全站唯一数据源（与 header 下拉 / 页脚共用）。 */
const tools = TOOLS
</script>

<style scoped>
.tool-card {
  height: 100%;
  transition: background-color var(--dur) var(--ease), transform var(--dur) var(--ease),
    box-shadow var(--dur) var(--ease);
}
.tool-card:hover {
  background: var(--n-3);
  transform: translateY(-3px);
  box-shadow: var(--shadow-lift);
}
@media (prefers-reduced-motion: reduce) {
  .tool-card {
    transition: background-color var(--dur) var(--ease);
  }
  .tool-card:hover {
    transform: none;
    box-shadow: var(--shadow-whisper);
  }
}
.tool-name {
  font-size: 16px;
  font-weight: 500;
  color: var(--n-10);
}
.tool-desc {
  color: var(--n-7);
  font-size: 13px;
  line-height: 1.54;
  margin-top: 8px;
}
.badge-ai {
  border-color: transparent;
  background: var(--accent-soft);
  color: var(--accent);
}
</style>
