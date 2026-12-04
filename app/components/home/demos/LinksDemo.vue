<template>
  <div class="lk">
    <div class="lk-head">
      <span class="lk-name"><span class="lk-dot" />导航收藏 · 粘贴即收</span>
      <span class="lk-badge"><Sparkles /> AI 补全</span>
    </div>
    <div class="lk-body">
      <!-- 粘贴输入行 -->
      <div class="lk-input" :class="{ filled: phase >= 1 }">
        <Link class="lk-input-ic" />
        <span class="lk-url">github.com/vuejs/core</span>
        <span class="lk-go" :class="{ on: phase >= 1 }">收藏</span>
      </div>
      <!-- 收藏卡：弹入 → AI 徽标 → 名称/描述渐现 → 标签逐个弹入 -->
      <div v-if="phase >= 2" class="lk-card" :class="{ in: phase >= 2 }">
        <div class="lk-card-top">
          <span class="lk-fav">V</span>
          <span class="lk-title" :class="{ show: phase >= 4 }">Vue.js 官方仓库</span>
          <span v-if="phase >= 3" class="lk-ai"><Sparkles /> 已补全</span>
        </div>
        <p class="lk-desc" :class="{ show: phase >= 5 }">渐进式 JavaScript 框架的官方实现与文档。</p>
        <div class="lk-tags">
          <span v-for="(t, i) in TAGS" :key="t" class="lk-tag" :class="{ in: phase >= 6 + i }">{{ t }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { Link, Sparkles } from '@lucide/vue'

/** 导航收藏橱窗演示：粘贴网址一键收藏 → 收藏卡弹出 + AI 补全元信息标签逐个点亮（滚动激活后循环）。 */

const props = defineProps<{ active: boolean }>()

const TAGS = ['前端', 'Vue', '文档']

const phase = ref(0)
let timers: ReturnType<typeof setTimeout>[] = []

/** 循环时序：URL 出现→点收藏→卡弹入→AI 徽标→名称→描述→标签→停顿重置。 */
function run() {
  reset()
  const seq = [300, 900, 1300, 1700, 2100, 2500, 2750, 3000, 4400]
  seq.forEach((at, k) => timers.push(setTimeout(() => (phase.value = k + 1), at)))
  timers.push(setTimeout(() => props.active && run(), 6400))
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
.lk {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-size: 13px;
}
.lk-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
}
.lk-name {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--n-7);
}
.lk-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}
.lk-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11.5px;
}
.lk-badge svg {
  width: 12px;
  height: 12px;
}
.lk-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
  padding: 18px;
}
/* 粘贴输入行 */
.lk-input {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 12px;
  border: 1px solid var(--n-3);
  border-radius: var(--radius-md);
  background: var(--n-1);
  font-family: var(--font-mono);
  font-size: 12.5px;
  color: var(--n-8);
  opacity: 0.55;
  transition: opacity 0.4s var(--ease), border-color 0.4s var(--ease);
}
.lk-input.filled {
  opacity: 1;
  border-color: var(--accent);
}
.lk-input-ic {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: var(--n-6);
}
.lk-url {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lk-go {
  padding: 3px 12px;
  border-radius: 999px;
  border: 1px solid var(--n-3);
  font-size: 11.5px;
  color: var(--n-6);
  font-family: inherit;
  transition: background-color 0.3s var(--ease), color 0.3s var(--ease), border-color 0.3s var(--ease);
}
.lk-go.on {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
/* 收藏卡 */
.lk-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--n-2);
  padding: 13px 15px;
  opacity: 0;
  transform: translateY(10px) scale(0.97);
  transition: opacity 0.5s var(--ease), transform 0.5s var(--ease);
}
.lk-card.in {
  opacity: 1;
  transform: none;
}
.lk-card-top {
  display: flex;
  align-items: center;
  gap: 10px;
}
.lk-fav {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--accent-soft);
  color: var(--accent);
  font-family: var(--font-serif);
  font-weight: 600;
  font-size: 14px;
  flex-shrink: 0;
}
.lk-title {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--n-10);
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.4s var(--ease), transform 0.4s var(--ease);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lk-title.show {
  opacity: 1;
  transform: none;
}
.lk-ai {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  white-space: nowrap;
  animation: lk-pop 0.4s var(--ease);
}
.lk-ai svg {
  width: 11px;
  height: 11px;
}
.lk-desc {
  margin: 8px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--n-7);
  opacity: 0;
  transition: opacity 0.4s var(--ease);
}
.lk-desc.show {
  opacity: 1;
}
.lk-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.lk-tag {
  padding: 2px 10px;
  border: 1px solid var(--accent);
  border-radius: 999px;
  color: var(--accent);
  font-size: 11.5px;
  opacity: 0;
  transform: scale(0.8);
  transition: opacity 0.35s var(--ease), transform 0.35s var(--ease);
}
.lk-tag.in {
  opacity: 1;
  transform: none;
}
@keyframes lk-pop {
  from {
    opacity: 0;
    transform: scale(0.8);
  }
}
</style>
