<template>
  <div class="pl">
    <div class="pl-head">
      <span class="pl-name"><span class="pl-dot" />每日计划 · AI 已整理</span>
      <span class="pl-badge"><Sparkles /> 3 项待办</span>
    </div>
    <ul class="pl-list">
      <li v-for="(t, i) in TASKS" :key="t" class="pl-task" :class="{ in: phase > i * 2, done: phase >= i * 2 + 2 }">
        <span class="pl-check"><Check v-if="phase >= i * 2 + 2" /></span>
        <span class="pl-label">{{ t }}</span>
      </li>
    </ul>
    <div class="pl-foot">
      <span class="pl-habit-label">习惯打卡 · 本周</span>
      <div class="pl-habit">
        <span v-for="n in 7" :key="n" class="pl-cell" :class="{ lit: phase >= 7 + n }" :style="{'--lv': n}" />
      </div>
      <span v-if="phase >= 14" class="pl-done"><Check /> 复盘完成</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { Check, Sparkles } from '@lucide/vue'

/** 每日计划橱窗演示：任务依次进场勾选划线 + 习惯热力条逐格点亮（滚动激活后循环播放）。 */

const props = defineProps<{ active: boolean }>()

const TASKS = ['整理周报要点', '评审 PR #42', '健身 30 分钟']

// 阶段机：0 起点；任务 i 进场=phase>i*2、完成=phase>=i*2+2；热力格 n 点亮=phase>=7+n
const phase = ref(0)
let timers: ReturnType<typeof setTimeout>[] = []

/** 循环时序：任务进场(200ms 间隔)→逐条勾选(500ms)→热力格逐格(120ms)→收尾→重置。 */
function run() {
  reset()
  const seq: number[] = [400, 600, 800, 1300, 1800, 2300, 2800, 2920, 3040, 3160, 3280, 3400, 3520, 3640, 4400]
  seq.forEach((at, k) => {
    timers.push(setTimeout(() => (phase.value = k + 1), at))
  })
  timers.push(setTimeout(() => props.active && run(), 6200))
}

function reset() {
  timers.forEach(clearTimeout)
  timers = []
  phase.value = 0
}

watch(
  () => props.active,
  (act) => {
    if (!act) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      phase.value = 99
      return
    }
    run()
  },
  { immediate: true }
)

onUnmounted(reset)
</script>

<style scoped>
.pl {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-size: 13px;
}
.pl-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
}
.pl-name {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--n-7);
}
.pl-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}
.pl-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11.5px;
}
.pl-badge svg {
  width: 12px;
  height: 12px;
}
/* 任务列表：进场淡入上移，完成后勾选+划线 */
.pl-list {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  margin: 0;
  padding: 16px 18px;
  list-style: none;
}
.pl-task {
  display: flex;
  align-items: center;
  gap: 10px;
  opacity: 0;
  transform: translateY(8px);
  transition: opacity 0.45s var(--ease), transform 0.45s var(--ease);
}
.pl-task.in {
  opacity: 1;
  transform: none;
}
.pl-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border: 1.5px solid var(--n-4);
  border-radius: 5px;
  flex-shrink: 0;
  color: #fff;
  transition: background-color 0.3s var(--ease), border-color 0.3s var(--ease);
}
.pl-task.done .pl-check {
  background: var(--accent);
  border-color: var(--accent);
}
.pl-check svg {
  width: 12px;
  height: 12px;
  animation: pl-pop 0.3s var(--ease);
}
.pl-label {
  position: relative;
  font-size: 13.5px;
  color: var(--n-9);
  transition: color 0.3s var(--ease);
}
.pl-label::after {
  content: '';
  position: absolute;
  left: 0;
  top: 55%;
  width: 0;
  height: 1.5px;
  background: var(--n-5);
  transition: width 0.35s var(--ease);
}
.pl-task.done .pl-label {
  color: var(--n-6);
}
.pl-task.done .pl-label::after {
  width: 100%;
}
/* 底部：习惯热力条 */
.pl-foot {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-top: 1px solid var(--border);
}
.pl-habit-label {
  font-size: 11.5px;
  color: var(--n-6);
}
.pl-habit {
  display: flex;
  gap: 5px;
  flex: 1;
}
.pl-cell {
  flex: 1;
  height: 16px;
  border-radius: 4px;
  background: var(--n-2);
  border: 1px solid var(--n-3);
  transition: background-color 0.35s var(--ease), border-color 0.35s var(--ease);
}
.pl-cell.lit {
  background: color-mix(in srgb, var(--accent) calc(var(--lv) * 12%), var(--n-1));
  border-color: color-mix(in srgb, var(--accent) 30%, transparent);
}
.pl-done {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  font-size: 11.5px;
  animation: pl-pop 0.45s var(--ease);
  white-space: nowrap;
}
.pl-done svg {
  width: 12px;
  height: 12px;
}
@keyframes pl-pop {
  from {
    opacity: 0;
    transform: scale(0.8);
  }
}
</style>
