<template>
  <section>
    <Card class="gap-0 p-4">
      <h2 class="sec-title">今日打卡</h2>
      <p class="sec-hint">名字带时间词（晨跑 / 23:30 前睡觉…）自动按一天先后排前，其余按添加序在后；点名字可改</p>

      <div v-if="loading && !habits.length" class="load-skeleton">
        <Skeleton class="h-4 w-2/3" />
        <Skeleton class="h-4 w-1/2" />
      </div>
      <p v-else-if="!habits.length" class="empty">🌱 还没有习惯。<br />晨跑 5 公里、睡前阅读、23:30 前睡觉…从一件小事开始。</p>

      <template v-else>
        <ul class="habit-list">
          <li v-for="h in timedHabits" :key="h.id" class="habit" :class="{ done: h.todayDone }">
            <Checkbox
              class="size-6 cursor-pointer"
              :model-value="h.todayDone"
              :aria-label="h.todayDone ? `取消今日打卡：${h.name}` : `今日打卡：${h.name}`"
              @update:model-value="toggle(h)"
            />
            <div class="body">
              <Input
                v-if="editingId === h.id"
                v-model="editingName"
                class="rename-input"
                size="sm"
                autofocus
                @keydown.enter="confirmRename(h)"
                @keydown.esc="cancelRename"
                @blur="confirmRename(h)"
              />
              <button v-else class="name" :title="`改名：${h.name}`" @click="startRename(h)">{{ h.name }}</button>
              <span class="meta">
                <span v-if="h.timeMinutes != null" class="time-tag">{{ fmtTime(h.timeMinutes) }}</span>
                连续 <b :class="{ pop: h.todayDone }">{{ h.streak }}</b> 天 · 累计 <b>{{ h.total }}</b> 天
              </span>
            </div>
            <div class="ops">
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button
                    variant="ghost"
                    size="xs"
                    class="op"
                    aria-label="打卡记录"
                    @click="openLogs(h)"
                  >
                    <CalendarDays style="width: 13px; height: 13px" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>补卡 / 撤销历史打卡</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button variant="ghost" size="xs" class="op del" aria-label="删除习惯" @click="remove(h)">
                    <Trash2 style="width: 13px; height: 13px" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>删除习惯（打卡记录一并删除）</TooltipContent>
              </Tooltip>
            </div>
          </li>
        </ul>

        <div v-if="timedHabits.length && otherHabits.length" class="group-sep" aria-hidden="true">
          <span>其他 · 按添加顺序</span>
        </div>

        <ul v-if="otherHabits.length" class="habit-list">
          <li v-for="h in otherHabits" :key="h.id" class="habit" :class="{ done: h.todayDone }">
            <Checkbox
              class="size-6 cursor-pointer"
              :model-value="h.todayDone"
              :aria-label="h.todayDone ? `取消今日打卡：${h.name}` : `今日打卡：${h.name}`"
              @update:model-value="toggle(h)"
            />
            <div class="body">
              <Input
                v-if="editingId === h.id"
                v-model="editingName"
                class="rename-input"
                size="sm"
                autofocus
                @keydown.enter="confirmRename(h)"
                @keydown.esc="cancelRename"
                @blur="confirmRename(h)"
              />
              <button v-else class="name" :title="`改名：${h.name}`" @click="startRename(h)">{{ h.name }}</button>
              <span class="meta">
                连续 <b :class="{ pop: h.todayDone }">{{ h.streak }}</b> 天 · 累计 <b>{{ h.total }}</b> 天
              </span>
            </div>
            <div class="ops">
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button
                    variant="ghost"
                    size="xs"
                    class="op"
                    aria-label="打卡记录"
                    @click="openLogs(h)"
                  >
                    <CalendarDays style="width: 13px; height: 13px" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>补卡 / 撤销历史打卡</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button variant="ghost" size="xs" class="op del" aria-label="删除习惯" @click="remove(h)">
                    <Trash2 style="width: 13px; height: 13px" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>删除习惯（打卡记录一并删除）</TooltipContent>
              </Tooltip>
            </div>
          </li>
        </ul>
      </template>

      <div class="add-row">
        <Input
          v-model="input"
          placeholder="习惯名，如：冥想 10 分钟"
          @keydown.enter="add()"
        />
        <VoiceMicButton compact @transcript="onVoice" />
        <Button :disabled="!input.trim()" @click="add()">添加</Button>
      </div>
    </Card>

    <HabitLogDialog :habit="logHabit" :open="logOpen" @update:open="logOpen = $event" @changed="load" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useHabits } from '~/composables/useHabits'
/**
 * 习惯打卡：每天重复的小事点一下圆钮即打卡（当天可反悔再点取消）。
 * 名字含时间词的习惯自动按一天先后排前（钟点/晨午晚睡前），其余按添加序在后；
 * 点名字进入改名，改名后时间词重新解析自动换分区。
 */
import { CalendarDays, Trash2 } from '@lucide/vue'
import { toast } from 'vue-sonner'
import HabitLogDialog from './HabitLogDialog.vue'

const { habits, loading, input, load, add, remove, toggle, rename } = useHabits()

onMounted(load)

/** 有时间语义的习惯（服务端已按从早到晚排好）。 */
const timedHabits = computed(() => habits.value.filter((h) => h.timeMinutes != null))
/** 无时间语义的习惯（按添加序）。 */
const otherHabits = computed(() => habits.value.filter((h) => h.timeMinutes == null))

// --- 打卡记录月历弹窗 ---
const logOpen = ref(false)
const logHabitId = ref<number | null>(null)
/** 弹窗对应的习惯（从列表实时取，补卡后连续/累计天数跟随刷新）。 */
const logHabit = computed(() => habits.value.find((h) => h.id === logHabitId.value) ?? null)

/** 打开某习惯的打卡记录月历。 */
function openLogs(h: { id: number }) {
  logHabitId.value = h.id
  logOpen.value = true
}

/** 语音添加：转写取首行（习惯名是单个短语），填入并直接创建。 */
function onVoice(text: string) {
  const first = text
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean)
  if (!first) return
  input.value = first
  add()
}

// --- 改名（回车/失焦保存，Esc 取消） ---
const editingId = ref<number | null>(null)
const editingName = ref('')

/** 进入某习惯的改名编辑态。 */
function startRename(h: { id: number; name: string }) {
  editingId.value = h.id
  editingName.value = h.name
}

/** 取消改名。 */
function cancelRename() {
  editingId.value = null
  editingName.value = ''
}

/** 确认改名（内容为空或未变化时静默取消）。 */
async function confirmRename(h: { id: number; name: string }) {
  if (editingId.value !== h.id) return
  const name = editingName.value.trim()
  editingId.value = null
  if (!name || name === h.name) return
  try {
    await rename(h, name)
  } catch {
    toast.error('改名失败，请重试')
  }
}

/** 分钟数显示为 HH:MM（时段词档位也统一显示时刻）。 */
function fmtTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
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
.habit-list {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}
.habit {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 10px 0;
  border-bottom: 1px solid var(--n-2);
}
.habit:last-child {
  border-bottom: none;
}
.body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.name {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  color: var(--n-10);
  cursor: text;
  text-align: left;
  transition: color var(--dur) var(--ease);
}
.name:hover {
  color: var(--accent);
}
.rename-input {
  width: 100%;
  height: 26px;
  font-size: 13px;
}
.time-tag {
  display: inline-block;
  margin-right: 6px;
  padding: 0 6px;
  border: 1px solid var(--n-3);
  border-radius: 9999px;
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 16px;
  color: var(--n-6);
}
/* 两分区之间的分组标题 */
.group-sep {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 4px 0 2px;
  font-size: 11px;
  color: var(--n-5);
}
.group-sep::before,
.group-sep::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--n-2);
}
.meta {
  font-size: 12px;
  color: var(--n-6);
}
.meta b {
  font-weight: 500;
  color: var(--n-8);
}
.habit.done .meta b:first-of-type {
  color: var(--accent);
}
/* 打卡后数字轻跳一下（只动 transform/opacity） */
.pop {
  display: inline-block;
  animation: pop 0.35s var(--ease);
}
@keyframes pop {
  0% {
    transform: scale(1);
  }
  45% {
    transform: scale(1.35);
    opacity: 0.75;
  }
  100% {
    transform: scale(1);
  }
}
.add-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 14px;
}
.add-row > :first-child {
  flex: 1;
}
.ops {
  display: flex;
  align-items: center;
  gap: 2px;
}
.op {
  color: var(--n-6);
  transition: color var(--dur) var(--ease);
}
.op:hover {
  color: var(--n-9);
}
.op.del {
  color: var(--error);
}
</style>

