<template>
  <Dialog :open="open" @update:open="(v: boolean) => emit('update:open', v)">
    <DialogContent class="sm:max-w-[360px] gap-0 p-4">
      <DialogHeader class="gap-1">
        <DialogTitle class="text-base font-medium">{{ habit?.name ?? '' }}</DialogTitle>
        <DialogDescription class="text-xs">
          连续 <b class="strong">{{ habit?.streak ?? 0 }}</b> 天 · 累计
          <b class="strong">{{ habit?.total ?? 0 }}</b> 天 · 点日期补卡或撤销误打
        </DialogDescription>
      </DialogHeader>

      <div class="cal">
        <div class="cal-head">
          <Button
            variant="ghost"
            size="xs"
            class="nav"
            :disabled="!canGoPrev"
            aria-label="上个月"
            @click="shiftMonth(-1)"
          >
            <ChevronLeft style="width: 15px; height: 15px" />
          </Button>
          <span class="cal-title">{{ viewYear }}年{{ viewMonth + 1 }}月</span>
          <Button
            variant="ghost"
            size="xs"
            class="nav"
            :disabled="!canGoNext"
            aria-label="下个月"
            @click="shiftMonth(1)"
          >
            <ChevronRight style="width: 15px; height: 15px" />
          </Button>
        </div>

        <div class="week-row">
          <span v-for="w in WEEKS" :key="w" class="week">{{ w }}</span>
        </div>

        <div class="grid">
          <template v-for="(cell, i) in cells" :key="`${i}-${cell ?? 'x'}`">
            <span v-if="cell === null" class="day blank" />
            <button
              v-else
              class="day"
              :class="{ done: done.has(cell), today: cell === today, off: isOff(cell) }"
              :disabled="isOff(cell)"
              :aria-label="`${cell} ${done.has(cell) ? '取消打卡' : '补打卡'}`"
              @click="clickDay(cell)"
            >
              {{ Number(cell.slice(8)) }}
            </button>
          </template>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
/**
 * 习惯打卡记录月历弹窗：翻页查看全部历史，点日期补卡 / 撤销误打。
 * 未来日期与习惯创建日之前不可点；翻页下界为创建月，上界为今天所在月。
 * 打卡请求由弹窗自行发起（useHabits 每次调用是独立实例，跨组件不共享），完成后 emit changed 让父列表刷新。
 */
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { toast } from 'vue-sonner'
import type { Habit } from '~/composables/useHabits'

const props = defineProps<{ habit: Habit | null; open: boolean }>()
const emit = defineEmits<{ 'update:open': [boolean]; changed: [] }>()

const WEEKS = ['一', '二', '三', '四', '五', '六', '日'] as const

/** 本地时区今天的 YYYY-MM-DD（toISOString 是 UTC，跨天会错）。 */
const today = computed(() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})

// --- 月历视图状态 ---
const viewYear = ref(2026)
const viewMonth = ref(0) // 0-11
const done = ref(new Set<string>())

/** 弹窗打开：视图重置到今天所在月，拉全量打卡日期。 */
watch(
  () => props.open,
  async (open) => {
    if (!open) return
    const now = new Date()
    viewYear.value = now.getFullYear()
    viewMonth.value = now.getMonth()
    done.value = new Set()
    if (!props.habit) return
    try {
      const res = await $fetch<{ dates: string[] }>(`/api/tools/daily-plan/habits/${props.habit.id}/logs`)
      done.value = new Set(res.dates)
    } catch {
      /* 拉取失败保持空集合，格子仍可点击重试 */
    }
  }
)

/** 习惯创建日（YYYY-MM-DD），早于它不可打卡。 */
const createdDate = computed(() => (props.habit?.createdAt ?? '').slice(0, 10))

/** 年月比较键（YYYY-MM）。 */
function ymOf(y: number, m: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}`
}
const viewYM = computed(() => ymOf(viewYear.value, viewMonth.value))
const todayYM = computed(() => today.value.slice(0, 7))
const canGoPrev = computed(() => viewYM.value > (createdDate.value || today.value).slice(0, 7))
const canGoNext = computed(() => viewYM.value < todayYM.value)

/** 翻页（±1 个月，越界由按钮 disabled 兜住）。 */
function shiftMonth(n: number) {
  const m = viewMonth.value + n
  if (m < 0) {
    viewMonth.value = 11
    viewYear.value--
  } else if (m > 11) {
    viewMonth.value = 0
    viewYear.value++
  } else {
    viewMonth.value = m
  }
}

/** 当月格子（前置空位补齐周一开头，末尾自然断行）。 */
const cells = computed<(string | null)[]>(() => {
  const offset = (new Date(viewYear.value, viewMonth.value, 1).getDay() + 6) % 7
  const days = new Date(viewYear.value, viewMonth.value + 1, 0).getDate()
  const arr: (string | null)[] = Array(offset).fill(null)
  for (let d = 1; d <= days; d++) {
    arr.push(`${ymOf(viewYear.value, viewMonth.value)}-${String(d).padStart(2, '0')}`)
  }
  return arr
})

/** 不可点击：未来日期，或早于习惯创建日。 */
function isOff(date: string): boolean {
  return date > today.value || date < createdDate.value
}

/** 点格子：补卡 / 撤销；服务端成功后翻转本地高亮并通知父列表刷新。 */
async function clickDay(date: string) {
  if (!props.habit) return
  try {
    await $fetch(`/api/tools/daily-plan/habits/${props.habit.id}/toggle`, {
      method: 'POST',
      body: { date }
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : ''
    toast.error(msg.slice(0, 60) || '打卡失败，请重试')
    return
  }
  const next = new Set(done.value)
  if (next.has(date)) next.delete(date)
  else next.add(date)
  done.value = next
  emit('changed')
}
</script>

<style scoped>
.strong {
  font-weight: 500;
  color: var(--accent);
}
.cal {
  margin-top: 10px;
}
.cal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}
.cal-title {
  font-size: 13px;
  color: var(--n-9);
}
.nav {
  width: 26px;
  height: 26px;
}
.week-row {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  margin-bottom: 2px;
}
.week {
  font-size: 11px;
  line-height: 20px;
  color: var(--n-5);
  text-align: center;
}
.grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}
.day {
  height: 32px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: none;
  font: inherit;
  font-size: 12px;
  color: var(--n-9);
  cursor: pointer;
  transition: background-color var(--dur) var(--ease), color var(--dur) var(--ease),
    border-color var(--dur) var(--ease);
}
.day:hover:not(:disabled) {
  background: var(--n-2);
}
.day.done {
  background: var(--accent);
  color: #fff;
}
.day.done:hover {
  background: var(--accent);
  opacity: 0.85;
}
.day.today {
  border-color: var(--accent);
}
.day.off {
  color: var(--n-4);
  cursor: not-allowed;
}
@media (prefers-reduced-motion: reduce) {
  .day {
    transition: none;
  }
}
</style>
