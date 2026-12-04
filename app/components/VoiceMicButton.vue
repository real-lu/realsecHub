<template>
  <div v-if="voice.supported" class="voice-mic" :class="{ compact }">
    <Tooltip :delay-duration="300">
      <TooltipTrigger as-child>
        <Button
          variant="outline"
          size="sm"
          class="mic-btn"
          :class="{ rec: st === 'recording' }"
          :disabled="st === 'uploading'"
          :aria-label="st === 'recording' ? '结束录音并转写' : '语音输入'"
          @click="voice.toggle()"
        >
      <span v-if="st === 'recording'" class="dot" />
      <Loader2 v-else-if="st === 'uploading'" class="spin" />
      <Mic v-else />
      <span v-if="st === 'recording'" class="txt">
        {{ compact ? `${voice.seconds.value}s` : `${voice.seconds.value}s / 30s` }}
      </span>
      <span v-else-if="st === 'uploading' && !compact" class="txt">转写中…</span>
      <span v-else-if="st === 'idle' && !compact" class="txt">语音输入</span>
    </Button>
      </TooltipTrigger>
      <TooltipContent>{{ st === 'recording' ? '结束录音并转写' : '语音输入' }}</TooltipContent>
    </Tooltip>
    <span v-if="voice.error.value" class="err" role="alert">{{ voice.error.value }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useVoiceInput } from '~/composables/useVoiceInput'
/**
 * 语音输入按钮（全站共享）：点击开始录音、再点结束并转写。
 * 三态：麦克风（空闲）→ 红点脉动 + 秒数（录音中）→ 转圈（转写中）。
 * 转写文本通过 transcript 事件抛给宿主输入框；浏览器不支持时整组隐藏。
 * compact 模式为图标紧凑态（并入输入行用），默认模式带文字说明。
 */
import { Loader2, Mic } from '@lucide/vue'

defineProps<{ compact?: boolean }>()

const emit = defineEmits<{ transcript: [text: string] }>()

const voice = useVoiceInput({ onTranscript: (t) => emit('transcript', t) })

const st = computed(() => voice.status.value)
</script>

<style scoped>
.voice-mic {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2rem;
}

.mic-btn :deep(svg) {
  width: 14px;
  height: 14px;
}

.mic-btn.rec {
  border-color: var(--error);
  color: var(--error);
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  background: var(--error);
  animation: pulse 1.2s ease-in-out infinite;
}

.err {
  font-size: 12px;
  color: var(--error);
}

.spin {
  animation: rotate 1s linear infinite;
}

/* 紧凑图标态：并入输入行，错误提示浮在按钮下方不占布局 */
.compact {
  position: relative;
}

.compact .mic-btn {
  gap: 4px;
  padding: 0 9px;
}

.compact .dot {
  width: 6px;
  height: 6px;
}

.compact .txt {
  font-size: 11px;
}

.compact .err {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 10;
  padding: 2px 8px;
  white-space: nowrap;
  background: var(--n-1);
  border: 1px solid var(--n-3);
  border-radius: 6px;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.4;
    transform: scale(0.75);
  }
}

@keyframes rotate {
  to {
    transform: rotate(360deg);
  }
}
</style>

