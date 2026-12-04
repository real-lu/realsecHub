<template>
  <section>
    <Card class="gap-0 p-4">
      <h2 class="sec-title">灵感速记</h2>
      <p class="sec-hint">突然想到的思路和点子先记下来，回头一条条变成行动</p>

      <div class="add-row">
        <Input
          v-model="input"
          placeholder="想到什么，随手记…（多行 = 多条，语音会先填到这里）"
          @keydown.enter="add()"
        />
        <Button variant="outline" :disabled="!input.trim() || polishing" @click="polish()">
          <Loader2 v-if="polishing" class="btn-spin" />
          <Wand2 v-else />
          优化
        </Button>
        <Button :disabled="!input.trim()" @click="add()">记下</Button>
      </div>
      <VoiceMicButton class="mt-3" @transcript="onVoiceTranscript" />

      <div v-if="loading && !ideas.length" class="load-skeleton">
        <Skeleton class="h-4 w-3/4" />
        <Skeleton class="h-4 w-1/2" />
        <Skeleton class="h-4 w-2/3" />
      </div>
      <p v-else-if="!ideas.length" class="empty">💡 还没有灵感。走路、洗澡时冒出来的点子，回来说一句就存下了。</p>

      <ul v-else class="idea-list">
        <li v-for="i in openIdeas" :key="i.id" class="idea">
          <div class="body">
            <span class="content">{{ i.content }}</span>
            <span class="time">{{ fmtTime(i.createdAt) }}</span>
          </div>
          <div class="ops">
            <Button variant="ghost" size="xs" class="op" title="转成今日待办" @click="toToday(i)">
              <ArrowRightToLine style="width: 13px; height: 13px" /> 今日
            </Button>
            <Button variant="ghost" size="xs" class="op" title="标记为已处理" @click="setStatus(i, 'done')">
              <Check style="width: 13px; height: 13px" /> 消化
            </Button>
            <Button variant="ghost" size="xs" class="op del" title="删除" @click="remove(i)">
              <Trash2 style="width: 13px; height: 13px" />
            </Button>
          </div>
        </li>
      </ul>

      <button v-if="doneIdeas.length" class="fold" @click="doneExpanded = !doneExpanded">
        已处理 {{ doneIdeas.length }} 条 {{ doneExpanded ? '▴' : '▾' }}
      </button>
      <ul v-if="doneExpanded" class="idea-list">
        <li v-for="i in doneIdeas" :key="i.id" class="idea done">
          <div class="body">
            <span class="content">{{ i.content }}</span>
            <span class="time">{{ fmtTime(i.createdAt) }}</span>
          </div>
          <div class="ops">
            <Button variant="ghost" size="xs" class="op" title="恢复为待处理" @click="setStatus(i, 'open')">
              <Undo2 style="width: 13px; height: 13px" /> 恢复
            </Button>
            <Button variant="ghost" size="xs" class="op del" title="删除" @click="remove(i)">
              <Trash2 style="width: 13px; height: 13px" />
            </Button>
          </div>
        </li>
      </ul>
    </Card>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useIdeas } from '~/composables/useIdeas'
/**
 * 灵感速记：突然想到的思路和点子随手记（支持语音一句话多条），
 * 待处理列表可一键转今日待办 / 标记消化 / 删除；已处理折叠展示。
 */
import { ArrowRightToLine, Check, Loader2, Trash2, Undo2, Wand2 } from '@lucide/vue'
import { toast } from 'vue-sonner'

const { ideas, loading, input, doneExpanded, openIdeas, doneIdeas, load, add, toToday, setStatus, remove } =
  useIdeas()

onMounted(load)

/** AI 逐行润色输入框内容：结果回填仍可编辑，确认后才入库。 */
const polishing = ref(false)
async function polish() {
  const text = input.value.trim()
  if (!text || polishing.value) return
  polishing.value = true
  try {
    const res = await $fetch<{ lines: string[] }>('/api/tools/daily-plan/ideas/polish', {
      method: 'POST',
      body: { text }
    })
    input.value = res.lines.join('\n')
    toast.success('已优化，确认无误后点「记下」保存')
  } catch (e: unknown) {
    const m = e as { data?: { statusMessage?: string }; message?: string }
    toast.error(m?.data?.statusMessage ?? m?.message ?? '优化失败了，稍后再试')
  } finally {
    polishing.value = false
  }
}

/** 语音转写先填入输入框（换行追加），确认后再手动记下。 */
function onVoiceTranscript(text: string) {
  const t = text.trim()
  if (!t) return
  input.value = input.value.trim() ? `${input.value.trimEnd()}\n${t}` : t
}

/** 时间展示：今天只显时刻，今年省年份。 */
function fmtTime(iso: string): string {
  const d = new Date(iso.replace(' ', 'T'))
  const now = new Date()
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return hm
  const md = `${d.getMonth() + 1}-${d.getDate()}`
  return d.getFullYear() === now.getFullYear() ? `${md} ${hm}` : `${d.getFullYear()}-${md}`
}
</script>

<style scoped>
.sec-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 500;
  color: var(--n-10);
}
.sec-hint {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-6);
}
.add-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.add-row > :first-child {
  flex: 1;
}
.btn-spin {
  width: 13px;
  height: 13px;
  animation: idea-spin 1s linear infinite;
}
@keyframes idea-spin {
  to {
    transform: rotate(360deg);
  }
}
.empty {
  margin: 24px 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--n-6);
  text-align: center;
}
.load-skeleton {
  margin: 16px 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.idea-list {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}
.idea {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  justify-content: space-between;
  padding: 9px 0;
  border-bottom: 1px solid var(--n-2);
}
.idea:last-child {
  border-bottom: none;
}
.body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.content {
  font-size: 14px;
  line-height: 1.55;
  color: var(--n-10);
  overflow-wrap: anywhere;
}
.idea.done .content {
  color: var(--n-6);
  text-decoration: line-through;
}
.time {
  font-size: 11px;
  color: var(--n-5);
}
.ops {
  display: flex;
  flex-shrink: 0;
  gap: 2px;
  align-items: center;
}
.op :deep(svg) {
  width: 13px;
  height: 13px;
}
.op.del {
  color: var(--error);
}
.fold {
  margin-top: 12px;
  padding: 0;
  border: none;
  background: none;
  font-size: 12px;
  color: var(--n-6);
  cursor: pointer;
  transition: color var(--dur) var(--ease);
}
.fold:hover {
  color: var(--n-9);
}
</style>

