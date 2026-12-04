<template>
  <div class="font-ctl" role="group" aria-label="正文字号">
    <button type="button" :disabled="scale <= MIN" aria-label="减小字号" @click="step(-1)">A-</button>
    <button type="button" class="font-ctl-num" title="点击恢复默认字号" @click="reset">
      {{ Math.round(scale * 100) }}%
    </button>
    <button type="button" :disabled="scale >= MAX" aria-label="增大字号" @click="step(1)">A+</button>
  </div>
</template>

<script setup lang="ts">
import { useArticleFont } from '~/composables/useArticleFont'
/** 文章字号调节按钮：A-/A+ 五档缩放（85%~115%），点击百分比恢复默认；变量与持久化逻辑在 useArticleFont。 */
const MIN = 0.85
const MAX = 1.15
const { scale, step, reset } = useArticleFont()
</script>

<style scoped>
.font-ctl {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.font-ctl button {
  border: none;
  background: none;
  padding: 2px 5px;
  font-size: 12px;
  line-height: 1.5;
  font-family: inherit;
  color: var(--n-6);
  cursor: pointer;
  border-radius: var(--radius);
  transition: color var(--dur) var(--ease), background-color var(--dur) var(--ease);
}
.font-ctl button:hover:not(:disabled) {
  color: var(--n-10);
  background: var(--n-3);
}
.font-ctl button:disabled {
  opacity: 0.4;
  cursor: default;
}
.font-ctl-num {
  font-variant-numeric: tabular-nums;
  min-width: 40px;
}
</style>
