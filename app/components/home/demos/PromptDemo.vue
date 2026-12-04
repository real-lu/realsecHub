<template>
  <div class="pd">
    <div class="pd-head">
      <span class="pd-name"><span class="pd-dot" />知识卡片 · 收录</span>
      <span class="pd-ai"><Sparkles /> AI 整理格式</span>
    </div>
    <div class="pd-body" :class="{ typing: !done }">
      <span v-for="(seg, i) in visibleSegs" :key="i" class="pd-seg" :class="{ 'prompt-var': seg.v && seg.full }">{{
        seg.t
      }}</span><span v-if="!done" class="pd-caret" />
    </div>
    <div class="pd-foot">
      <span class="pd-chip">原文已留存 · 可回溯</span>
      <span class="pd-chip var" v-text="'「' + VAR_TEXT + '」高亮'" />
      <span v-if="copied" class="pd-copied"><Check /> 已复制</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { Check, Sparkles } from '@lucide/vue'

/** 知识卡片橱窗演示：打字机逐字录入 + {{变量}} 打完点亮高亮 + 「已复制」循环反馈（滚动激活后播放）。 */

const props = defineProps<{ active: boolean }>()

// 变量徽标文案（含 {{}} 字面量，经 v-text 输出避免模板插值截断）
const VAR_TEXT = '{{变量}}'

// 演示文本（真实提示词片段，含变量占位）
const RAW = '请调研当前市场上{{目标岗位}}的招聘 JD，结合{{目标技术}}的主流趋势，为我编写一份系统化、由浅入深的技术学习教程，并附{{学习周期}}建议。'

/** 按 {{变量}} 拆段：普通文本 / 变量段。 */
interface Seg {
  t: string
  v: boolean
  full: boolean
}
const segs: { t: string; v: boolean }[] = []
for (const m of RAW.split(/(\{\{[^}]+\}\})/)) {
  if (m) segs.push({ t: m, v: m.startsWith('{{') })
}
const total = segs.reduce((n, s) => n + s.t.length, 0)

// 打字状态
const typed = ref(0)
const done = computed(() => typed.value >= total)
const copied = ref(false)
let timer: ReturnType<typeof setInterval> | null = null
let cycleTimer: ReturnType<typeof setTimeout> | null = null

/** 已打出的段（当前进行中的变量段不高亮，完整后才「点亮」）。 */
const visibleSegs = computed<Seg[]>(() => {
  let used = 0
  const out: Seg[] = []
  for (const s of segs) {
    if (typed.value >= used + s.t.length) {
      out.push({ ...s, full: true })
    } else if (typed.value > used) {
      out.push({ t: s.t.slice(0, typed.value - used), v: s.v, full: false })
    }
    used += s.t.length
  }
  return out
})

/** 启动打字循环：打完 → 已复制徽标 → 清空重来。 */
function start() {
  stopTimer()
  typed.value = 0
  copied.value = false
  timer = setInterval(() => {
    typed.value++
    if (done.value) {
      stopTimer()
      cycleTimer = setTimeout(() => {
        copied.value = true
        cycleTimer = setTimeout(() => {
          copied.value = false
          if (props.active) start()
        }, 1600)
      }, 600)
    }
  }, 55)
}

function stopTimer() {
  if (timer) clearInterval(timer)
  if (cycleTimer) clearTimeout(cycleTimer)
  timer = null
  cycleTimer = null
}

watch(
  () => props.active,
  (act) => {
    if (!act) return
    // 尊重系统减动效：直接展示全文与高亮，不打字不循环
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      typed.value = total
      return
    }
    start()
  },
  { immediate: true }
)

onUnmounted(stopTimer)
</script>

<style scoped>
.pd {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-size: 13px;
}
.pd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
}
.pd-name {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--n-7);
}
.pd-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}
.pd-ai {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11.5px;
}
.pd-ai svg {
  width: 12px;
  height: 12px;
}
/* 正文：等宽打字区 */
.pd-body {
  flex: 1;
  padding: 14px 16px;
  font-family: var(--font-mono);
  font-size: 12.5px;
  line-height: 1.9;
  color: var(--n-8);
  word-break: break-all;
}
.pd-caret {
  display: inline-block;
  width: 7px;
  height: 15px;
  margin-left: 1px;
  vertical-align: -2px;
  background: var(--accent);
  animation: pd-blink 0.9s steps(1) infinite;
}
@keyframes pd-blink {
  50% {
    opacity: 0;
  }
}
.pd-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid var(--border);
}
.pd-chip {
  padding: 3px 10px;
  border: 1px solid var(--n-3);
  border-radius: 999px;
  background: var(--n-2);
  font-size: 11.5px;
  color: var(--n-7);
}
.pd-chip.var {
  border-color: var(--accent);
  color: var(--accent);
}
.pd-copied {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  font-size: 11.5px;
  animation: pd-pop 0.45s var(--ease);
}
.pd-copied svg {
  width: 12px;
  height: 12px;
}
@keyframes pd-pop {
  from {
    opacity: 0;
    transform: scale(0.8);
  }
}
</style>
