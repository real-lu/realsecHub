<template>
  <main class="container-wide rise" style="padding: 56px 24px 40px">
    <span class="eyebrow">Toolbox</span>
    <h1 class="page-title">每日计划</h1>
    <p class="page-sub">粘贴零散待办，AI 整理成今日计划；灵感速记、习惯打卡、每日复盘、目标拆解一站完成。</p>

    <Tabs v-model="tab">
      <TabsList class="tabs-list">
        <TabsTrigger v-for="t in tabs" :key="t.key" :value="t.key" class="tab">
          {{ t.label }}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="today">
        <TodayPlan />
      </TabsContent>
      <TabsContent value="ideas">
        <IdeasBox />
      </TabsContent>
      <TabsContent value="habits">
        <HabitTracker />
      </TabsContent>
      <TabsContent value="track">
        <TrackHistory />
      </TabsContent>
      <TabsContent value="review">
        <DailyReview />
      </TabsContent>
      <TabsContent value="goals">
        <GoalBoard />
      </TabsContent>
    </Tabs>
  </main>
</template>

<script setup lang="ts">
import { watch } from 'vue'
import { navigateTo, useHead, useRoute, useUserSession } from '#imports'
useHead({ title: '每日计划' })
import TodayPlan from '~/components/tools/daily-plan/TodayPlan.vue'
import IdeasBox from '~/components/tools/daily-plan/IdeasBox.vue'
import HabitTracker from '~/components/tools/daily-plan/HabitTracker.vue'
import TrackHistory from '~/components/tools/daily-plan/TrackHistory.vue'
import DailyReview from '~/components/tools/daily-plan/DailyReview.vue'
import GoalBoard from '~/components/tools/daily-plan/GoalBoard.vue'
import { type TabKey } from '~/composables/useDailyPlan'
import { useDailyPlan } from '~/composables/useDailyPlan'

const { tab, tabs } = useDailyPlan()

// Tab 与 URL query 同步：刷新/分享从 ?tab= 恢复（setup 同步阶段，SSR 首屏即正确无闪跳），
// 切换时 replace 回写（不产生历史记录）。
// URL 带 tab 参数时无条件按其赋值（合法恢复 / 垃圾值回落今日）；无参数时仅服务端强制回落——
// 服务器模块级状态跨请求共享，不重置会把上一请求的页签残留渲染给下一个用户；
// 客户端无参数则保留内存状态（SPA 内部返回保持上次页签，真刷新模块重置自然回落今日）
const route = useRoute()

// 登录守卫：未登录跳登录页，登录后回到当前页
const { loggedIn } = useUserSession()
if (!loggedIn.value) {
  await navigateTo(`/login?redirect=${encodeURIComponent(route.fullPath)}`, { replace: true })
}

const q = route.query.tab
if (typeof q === 'string') {
  tab.value = tabs.some((t) => t.key === q) ? (q as TabKey) : 'today'
} else if (import.meta.server) {
  tab.value = 'today'
}
watch(tab, (v) => {
  navigateTo({ query: { ...route.query, tab: v } }, { replace: true })
})
</script>

<style scoped>
/* 页签：Yohaku 下划线式（覆盖 shadcn 默认胶囊观感） */
.tabs-list {
  display: flex;
  gap: 2px;
  width: 100%;
  height: auto;
  justify-content: flex-start;
  background: transparent;
  border-radius: 0;
  padding: 0;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
}
.tab {
  position: relative;
  height: auto;
  border-radius: 0;
  background: transparent;
  padding: 9px 14px;
  font-size: 14px;
  font-weight: 400;
  color: var(--n-7);
  white-space: nowrap;
  transition: color var(--dur) var(--ease);
}
.tab:hover {
  color: var(--n-10);
}
.tab[data-state='active'] {
  color: var(--n-10);
  font-weight: 500;
}
.tab[data-state='active']::after {
  content: '';
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: -1px;
  height: 2px;
  background: var(--accent);
  border-radius: 1px;
}
</style>
