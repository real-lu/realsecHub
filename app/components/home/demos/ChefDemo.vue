<template>
  <div class="cf">
    <div class="cf-head">
      <span class="cf-name"><span class="cf-dot" />私人厨师 · 拍照识食材</span>
      <span class="cf-badge"><Sparkles /> 联网菜谱</span>
    </div>
    <div class="cf-body">
      <!-- 食材盘 -->
      <div class="cf-plate">
        <span v-for="(f, i) in FOODS" :key="f.e" class="cf-food" :class="{ in: phase >= i + 1 }">{{ f.e }}</span>
        <!-- 扫描线 -->
        <span v-if="phase >= 4 && phase < 6" class="cf-scan" />
      </div>
      <!-- 菜谱卡 -->
      <div v-if="phase >= 6" class="cf-card" :class="{ in: phase >= 6 }">
        <span class="cf-title">番茄西兰花炒牛肉</span>
        <ul class="cf-steps">
          <li v-for="(s, i) in STEPS" :key="s" :class="{ in: phase >= 7 + i }">{{ s }}</li>
        </ul>
        <span v-if="phase >= 10" class="cf-found"><Check /> 联网参考 3 篇菜谱</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { Check, Sparkles } from '@lucide/vue'

/** 私人厨师橱窗演示：食材弹入 → 视觉扫描线 → 菜谱卡与步骤依次进场（滚动激活后循环）。 */

const props = defineProps<{ active: boolean }>()

const FOODS = [{ e: '🍅' }, { e: '🥦' }, { e: '🥩' }]
const STEPS = ['牛肉切片腌制 10 分钟', '蒜末爆香，大火快炒', '勾薄芡收汁出锅']

const phase = ref(0)
let timers: ReturnType<typeof setTimeout>[] = []

/** 循环时序：食材逐个(300ms)→扫描(1.2s)→菜谱卡→步骤逐条→徽标→重置。 */
function run() {
  reset()
  const seq = [250, 550, 850, 1500, 2900, 3300, 3700, 4100, 4500, 5900]
  seq.forEach((at, k) => timers.push(setTimeout(() => (phase.value = k + 1), at)))
  timers.push(setTimeout(() => props.active && run(), 7800))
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
.cf {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-size: 13px;
}
.cf-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
}
.cf-name {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--n-7);
}
.cf-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}
.cf-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11.5px;
}
.cf-badge svg {
  width: 12px;
  height: 12px;
}
.cf-body {
  flex: 1;
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 18px;
}
/* 食材盘 */
.cf-plate {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  border: 1px solid var(--n-3);
  border-radius: var(--radius-md);
  background: var(--n-1);
  overflow: hidden;
  flex-shrink: 0;
}
.cf-food {
  font-size: 26px;
  line-height: 1.2;
  opacity: 0;
  transform: scale(0.5);
  transition: opacity 0.4s var(--ease), transform 0.4s var(--ease);
}
.cf-food.in {
  opacity: 1;
  transform: none;
}
/* 视觉扫描线：上下扫一遍 */
.cf-scan {
  position: absolute;
  left: 6px;
  right: 6px;
  height: 2px;
  border-radius: 2px;
  background: var(--accent);
  box-shadow: 0 0 12px color-mix(in srgb, var(--accent) 60%, transparent);
  animation: cf-scan 1.3s var(--ease) both;
}
@keyframes cf-scan {
  from {
    top: 4px;
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  to {
    top: calc(100% - 6px);
    opacity: 0;
  }
}
/* 菜谱卡 */
.cf-card {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
  opacity: 0;
  transform: translateX(10px);
  transition: opacity 0.5s var(--ease), transform 0.5s var(--ease);
}
.cf-card.in {
  opacity: 1;
  transform: none;
}
.cf-title {
  font-family: var(--font-serif);
  font-size: 17px;
  font-weight: 600;
  color: var(--n-10);
}
.cf-steps {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cf-steps li {
  position: relative;
  padding-left: 16px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--n-7);
  opacity: 0;
  transform: translateY(5px);
  transition: opacity 0.35s var(--ease), transform 0.35s var(--ease);
}
.cf-steps li.in {
  opacity: 1;
  transform: none;
}
.cf-steps li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 7px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0.7;
}
.cf-found {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  align-self: flex-start;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  animation: cf-pop 0.4s var(--ease);
}
.cf-found svg {
  width: 11px;
  height: 11px;
}
@keyframes cf-pop {
  from {
    opacity: 0;
    transform: scale(0.8);
  }
}
/* 窄屏：上下堆叠 */
@media (max-width: 520px) {
  .cf-body {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
