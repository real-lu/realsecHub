<template>
  <section class="container-wide showcase">
    <div class="block-head">
      <div class="block-head-left">
        <span class="block-index">01</span>
        <h2 class="serif-title">Showcase</h2>
      </div>
      <NuxtLink to="/tools" class="more">全部工具 →</NuxtLink>
    </div>
    <div class="modules">
      <WorkModule v-for="(t, i) in showcaseTools" :key="t.to" :tool="t" :odd="i % 2 === 1">
        <template #default="{ active }">
          <component :is="DEMOS[t.to]" v-if="DEMOS[t.to]" :active="active" />
          <div v-else class="stage-fallback">
            <span class="sf-kind">{{ t.kind }}</span>
            <span class="sf-name">{{ t.name }}</span>
            <p class="sf-desc">{{ t.sell }}</p>
            <div class="sf-tech">
              <span v-for="x in t.tech" :key="x">{{ x }}</span>
            </div>
          </div>
        </template>
      </WorkModule>
    </div>
  </section>
</template>

<script setup lang="ts">
import { TOOLS } from '~/utils/tools'
import { markRaw, type Component } from 'vue'
import WorkModule from './WorkModule.vue'
import PlanDemo from './demos/PlanDemo.vue'
import LinksDemo from './demos/LinksDemo.vue'
import PromptDemo from './demos/PromptDemo.vue'
import ChefDemo from './demos/ChefDemo.vue'

/** 首页工具橱窗容器：TOOLS 展示位工具逐一编号叙事，每工具配纯 CSS 定时器演示。 */

/** 路由 → Demo 组件映射（未配的落静态纸面构图）。 */
const DEMOS: Record<string, Component> = {
  '/tools/ai/daily-plan': markRaw(PlanDemo),
  '/tools/links': markRaw(LinksDemo),
  '/tools/prompts': markRaw(PromptDemo),
  '/tools/ai/chef': markRaw(ChefDemo)
}

/** 参与橱窗的工具（带编号的）。 */
const showcaseTools = TOOLS.filter((t) => t.no)
</script>

<style scoped>
.showcase {
  padding: 40px 24px 10px;
}
.block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 8px;
}
/* 区块编号：brutalist chip（与首页同款） */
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
.more {
  font-size: 13px;
  color: var(--n-6);
  transition: color var(--dur) var(--ease);
}
.more:hover {
  color: var(--accent);
}
/* 模块纵向错峰：入场延迟按序递增（配合激活态转场） */
.modules > :nth-child(2) {
  transition-delay: 60ms;
}
/* 无 Demo 的静态舞台：纸面居中构图 */
.stage-fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 100%;
  min-height: 300px;
  padding: 28px;
  text-align: center;
}
.sf-kind {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.02em;
  color: var(--n-6);
}
.sf-name {
  font-family: var(--font-serif);
  font-size: 30px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--n-10);
}
.sf-desc {
  max-width: 340px;
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--n-7);
}
.sf-tech {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 7px;
  margin-top: 4px;
}
.sf-tech span {
  padding: 3px 10px;
  border: 1px solid var(--n-3);
  border-radius: 999px;
  font-size: 11.5px;
  font-family: var(--font-mono);
  color: var(--n-6);
}
</style>
