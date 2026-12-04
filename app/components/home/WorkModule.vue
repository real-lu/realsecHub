<template>
  <article ref="moduleRef" class="work-module" :class="{ rev: odd, act: isActive }">
    <span class="pnum" aria-hidden="true">{{ tool.no }}</span>
    <div class="pcard">
      <div class="stage">
        <slot :active="isActive" />
      </div>
      <div class="pinfo">
        <div class="pinfo-head">
          <h3 class="pinfo-name">{{ tool.name }}</h3>
          <Badge variant="outline" :class="{ 'badge-ai': tool.ai }">{{ tool.kind }}</Badge>
        </div>
        <p class="pinfo-sell">{{ tool.sell }}</p>
        <div class="pinfo-tech">
          <span v-for="x in tool.tech" :key="x">{{ x }}</span>
        </div>
        <NuxtLink :to="tool.to" class="pinfo-cta">进入工具 →</NuxtLink>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useScrollActive } from '~/composables/useScrollActive'
import type { ToolMeta } from '~/utils/tools'

/** 橱窗模块（参照 oiloil work-module）：编号 + 演示舞台 + 信息列；滚动激活后 3D 滚带进场。 */

const props = defineProps<{
  tool: ToolMeta
  /** 奇数行反向布局（舞台右、信息左） */
  odd: boolean
}>()

const moduleRef = ref<HTMLElement | null>(null)
const { isActive } = useScrollActive(moduleRef, 0.15)
</script>

<style scoped>
.work-module {
  position: relative;
  padding: 40px 0 56px;
  /* 初始态：淡出 + 3D 仰角，激活后 transition 归位（perspective 滚带） */
  opacity: 0;
  transform: perspective(900px) rotateX(6deg) translate3d(0, 28px, 0);
  transform-origin: 50% 100%;
  transition:
    opacity 0.9s var(--ease),
    transform 0.9s var(--ease);
}
.work-module.act {
  opacity: 1;
  transform: none;
}
/* 大编号：模块左上角 mono 淡字 */
.pnum {
  position: absolute;
  top: 6px;
  left: -6px;
  font-family: var(--font-mono);
  font-size: 44px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--n-4);
  opacity: 0.55;
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}
.pcard {
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  gap: 36px;
  align-items: stretch;
}
/* 奇数行反向：舞台在右 */
.work-module.rev .pcard {
  grid-template-columns: 1fr 1.15fr;
}
.work-module.rev .stage {
  order: 2;
}
.work-module.rev .pinfo {
  order: 1;
}
/* 演示舞台：纸面卡，内嵌 Demo */
.stage {
  min-height: 300px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg, var(--radius-md));
  background: var(--n-1);
  box-shadow: var(--shadow-lift);
  overflow: hidden;
}
/* 信息列 */
.pinfo {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  padding: 8px 0;
}
.pinfo-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.pinfo-name {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 24px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--n-10);
}
.badge-ai {
  border-color: transparent;
  background: var(--accent-soft);
  color: var(--accent);
}
.pinfo-sell {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--n-7);
}
.pinfo-tech {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.pinfo-tech span {
  padding: 3px 10px;
  border: 1px solid var(--n-3);
  border-radius: 999px;
  font-size: 11.5px;
  font-family: var(--font-mono);
  color: var(--n-6);
}
.pinfo-cta {
  margin-top: 6px;
  font-size: 13.5px;
  color: var(--accent);
  transition: color var(--dur) var(--ease);
  align-self: flex-start;
}
.pinfo-cta:hover {
  color: var(--accent-hover);
}
/* 窄屏：单列堆叠（舞台在上） */
@media (max-width: 860px) {
  .pcard,
  .work-module.rev .pcard {
    grid-template-columns: 1fr;
    gap: 20px;
  }
  .work-module.rev .stage,
  .work-module.rev .pinfo {
    order: initial;
  }
  .stage {
    min-height: 260px;
  }
  .pnum {
    font-size: 34px;
  }
}
/* 减动效：直接呈现，不滚带 */
@media (prefers-reduced-motion: reduce) {
  .work-module {
    opacity: 1;
    transform: none;
    transition: none;
  }
}
</style>
