<template>
  <section>
    <header class="nav-row">
      <Button variant="secondary" size="sm" @click="shiftDay(-1)">‹ 前一天</Button>
      <Input v-model="reviewDate" type="date" class="date-input" @change="loadReviewPage" />
      <Button
        variant="secondary"
        size="sm"
        :disabled="reviewDate >= todayDate"
        @click="shiftDay(1)"
      >
        后一天 ›
      </Button>
      <Badge v-if="isToday" variant="outline">今天</Badge>
    </header>

    <div class="grid2">
      <Card class="gap-0 p-4">
        <h2 class="sec-title">{{ isToday ? '今日三问' : reviewDate.slice(5) + ' 复盘' }}</h2>
        <label class="q">
          <span class="q-label">① 今天完成得最好的是什么</span>
          <Textarea v-model="review.qBest" rows="3" placeholder="给自己一点肯定…" />
        </label>
        <label class="q">
          <span class="q-label">② 什么没完成，原因是什么</span>
          <Textarea v-model="review.qUnfinished" rows="3" placeholder="诚实面对，不用苛责…" />
        </label>
        <label class="q">
          <span class="q-label">③ 明天要改进的一件事</span>
          <Textarea v-model="review.qImprove" rows="3" placeholder="只要一件，小而具体…" />
        </label>
        <Button :disabled="savingReview" @click="saveReview()">
          {{ savingReview ? '保存中…' : isToday ? '保存复盘' : '保存这份复盘' }}
        </Button>
      </Card>

      <Card class="gap-0 p-4">
        <header class="head-row">
          <h2 class="sec-title">未完成 · {{ unfinished.length }} 项</h2>
          <Button
            v-if="unfinished.length"
            variant="secondary"
            size="sm"
            @click="runPostponeAll"
          >
            {{ isToday ? '全部顺延到明天' : '全部移到今天' }}
          </Button>
        </header>

        <p v-if="!unfinished.length" class="empty">
          {{ emptyText }}
        </p>

        <ul v-else class="plain-list">
          <li v-for="t in unfinished" :key="t.id">
            <span class="dot" />
            <span class="t-name">{{ t.name }}</span>
          </li>
        </ul>

        <p v-if="unfinished.length" class="tip">
          {{
            isToday
              ? '顺延的任务会出现在明天的计划里，并带上「顺延」标记。'
              : '这些任务会移入今天的计划末尾，并带上「顺延」标记。'
          }}
        </p>
      </Card>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useDailyPlan } from '~/composables/useDailyPlan'
const {
  todayDate,
  tasks,
  reviewTasks,
  review,
  reviewDate,
  savingReview,
  loadReviewPage,
  saveReview,
  postponeAll
} = useDailyPlan()

onMounted(loadReviewPage)

// --- 日期导航（本地时区，与追踪打卡同款交互） ---
const isToday = computed(() => reviewDate.value === todayDate.value)

/** 回看日期前后移动 n 天并重拉数据。 */
function shiftDay(n: number) {
  const [y, m, d] = reviewDate.value.split('-').map(Number)
  const dt = new Date(y!, (m ?? 1) - 1, (d ?? 1) + n)
  reviewDate.value = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  loadReviewPage()
}

// 今天用实时任务（顺延后即时刷新），历史日期用按日拉取的快照
const displayTasks = computed(() => (isToday.value ? tasks.value : reviewTasks.value))
const unfinished = computed(() => displayTasks.value.filter((t) => !t.done))

const emptyText = computed(() => {
  if (displayTasks.value.length) {
    return isToday.value ? '🍵 今日任务都完成了，好好休息。' : '这一天的任务都完成了。'
  }
  return isToday.value ? '🌙 今天还没有任务，先去生成一份计划吧。' : '这一天没有留下任务记录。'
})

/** 把回看日期的未完成任务整体顺延到今天。 */
async function runPostponeAll() {
  try {
    await postponeAll(reviewDate.value, isToday.value ? undefined : todayDate.value)
  } catch {
    // 提示已由 api 出口给出
  }
}
</script>

<style scoped>
.nav-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}
.date-input {
  width: 160px;
}

.grid2 {
  display: grid;
  grid-template-columns: 1fr;
  gap: 18px;
}
@media (min-width: 900px) {
  .grid2 {
    grid-template-columns: 1.2fr 1fr;
    align-items: start;
  }
}

.sec-title {
  margin: 0 0 14px;
  font-size: 15px;
  font-weight: 500;
  color: var(--n-10);
}

.q {
  display: block;
  margin-bottom: 14px;
}
.q-label {
  display: block;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 500;
  color: var(--n-8);
}
.q :deep(textarea) {
  min-height: 84px;
}

.head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}
.head-row .sec-title {
  margin: 0;
}

.empty {
  text-align: center;
  color: var(--n-6);
  font-size: 13px;
  line-height: 2;
  padding: 36px 0;
  margin: 0;
}

.plain-list {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
}
.plain-list li {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 10px 2px;
  border-bottom: 1px solid var(--border);
}
.plain-list li:last-child {
  border-bottom: none;
}
.dot {
  flex-shrink: 0;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--n-5);
  transform: translateY(-2px);
}
.t-name {
  color: var(--n-9);
  font-size: 14px;
  line-height: 1.57;
  word-break: break-word;
}

.tip {
  margin: 14px 0 0;
  font-size: 12px;
  color: var(--n-6);
}
</style>
