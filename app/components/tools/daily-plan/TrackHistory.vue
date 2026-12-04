<template>
  <section>
    <Card class="gap-0 p-4">
      <header class="nav-row">
        <Button variant="secondary" size="sm" @click="shiftDay(-1)">‹ 前一天</Button>
        <Input v-model="trackDate" type="date" class="date-input" @change="loadTrackTasks" />
        <Button
          variant="secondary"
          size="sm"
          :disabled="trackDate >= todayDate"
          @click="shiftDay(1)"
        >
          后一天 ›
        </Button>
        <Badge v-if="trackDate === todayDate" variant="outline">今天</Badge>
      </header>

      <p v-if="trackLoading" class="empty">读取中…</p>
      <p v-else-if="!trackTasks.length" class="empty">
        📅 这一天没有安排。<br />
        可以回看其他日期，或去今日计划补上。
      </p>

      <ul v-else class="task-list">
        <li v-for="t in trackTasks" :key="t.id" class="task" :class="{ done: t.done }">
          <Checkbox
            :model-value="t.done"
            class="check"
            :aria-label="t.done ? '标记未完成' : '补一个勾'"
            @update:model-value="toggleTask(t, 'track')"
          />
          <div class="body">
            <span class="name">{{ t.name }}</span>
            <div v-if="metaOf(t).length" class="meta">
              <Badge v-for="m in metaOf(t)" :key="m.label" variant="outline" :class="m.cls">
                {{ m.label }}
              </Badge>
            </div>
          </div>
          <div v-if="!t.done && trackDate < todayDate" class="ops">
            <Button variant="ghost" size="xs" class="op" @click="postponeTask(t, todayDate)">
              移到今天
            </Button>
          </div>
        </li>
      </ul>
    </Card>

    <div class="stat-grid">
      <Card class="stat gap-1.5 p-4">
        <span class="stat-label">本周完成率</span>
        <span class="stat-num">{{ stats?.weekRate == null ? '—' : stats.weekRate + '%' }}</span>
        <span v-if="stats?.weekRate == null" class="stat-sub">本周还没有任务</span>
      </Card>
      <Card class="stat gap-1.5 p-4">
        <span class="stat-label">连续打卡</span>
        <span class="stat-num">{{ stats?.streak ?? 0 }}<small class="unit"> 天</small></span>
        <span class="stat-sub">每天至少完成一件，就算打卡</span>
      </Card>
      <Card class="stat chart-card gap-1.5 p-4">
        <span class="stat-label">近 7 日完成数</span>
        <div class="chart">
          <div
            v-for="d in stats?.last7 ?? []"
            :key="d.date"
            class="col"
            :title="`${d.date}：完成 ${d.done} / ${d.total}`"
          >
            <div class="bar-wrap">
              <div class="bar" :class="{ today: d.date === todayDate }" :style="{ height: barH(d) }" />
            </div>
            <span class="bar-num">{{ d.done }}</span>
            <span class="bar-date">{{ d.date.slice(5) }}</span>
          </div>
        </div>
      </Card>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { type DayStat, type Task } from '~/composables/useDailyPlan'
import { useDailyPlan } from '~/composables/useDailyPlan'

const { todayDate, trackDate, trackTasks, trackLoading, stats, toggleTask, loadTrackTasks, postponeTask } =
  useDailyPlan()

onMounted(loadTrackTasks)

// --- 日期切换（本地时区，跳过 UTC 坑） ---
function shiftDay(n: number) {
  const [y, m, d] = trackDate.value.split('-').map(Number)
  const dt = new Date(y!, (m ?? 1) - 1, (d ?? 1) + n)
  trackDate.value = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  loadTrackTasks()
}

// --- 徽标 ---
const PRIORITY_LABEL: Record<string, string> = { high: '高', medium: '中', low: '低' }
const CATEGORY_LABEL: Record<string, string> = { work: '工作', study: '学习', life: '生活' }

function metaOf(t: Task): { label: string; cls?: string }[] {
  const out: { label: string; cls?: string }[] = []
  if (t.postponed) out.push({ label: '顺延', cls: 'badge-postponed' })
  if (t.timeSlot) out.push({ label: t.timeSlot })
  if (t.priority && PRIORITY_LABEL[t.priority]) {
    out.push({ label: PRIORITY_LABEL[t.priority]!, cls: t.priority === 'high' ? 'badge-high' : undefined })
  }
  if (t.category && CATEGORY_LABEL[t.category]) out.push({ label: CATEGORY_LABEL[t.category]! })
  return out
}

// --- 柱状图：高度按 7 日最大值归一 ---
function barH(d: DayStat): string {
  const max = Math.max(...(stats.value?.last7 ?? []).map((x) => x.done), 1)
  if (d.done === 0) return '3px'
  return `${Math.max(12, Math.round((d.done / max) * 100))}%`
}
</script>

<style scoped>
.nav-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.date-input {
  width: 160px;
}

.empty {
  text-align: center;
  color: var(--n-6);
  font-size: 13px;
  line-height: 2;
  padding: 36px 0;
  margin: 0;
}

/* 任务行（回看 + 补勾选） */
.task-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.task {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 2px;
  border-bottom: 1px solid var(--border);
}
.task:last-child {
  border-bottom: none;
}
.task .check {
  margin-top: 3px;
  border-radius: var(--radius-md);
  transition: background-color var(--dur) var(--ease), border-color var(--dur) var(--ease);
}
.body {
  flex: 1;
  min-width: 0;
}
.name {
  color: var(--n-9);
  font-size: 14px;
  line-height: 1.57;
  word-break: break-word;
  transition: color var(--dur) var(--ease);
}
.task.done .name {
  color: var(--n-6);
  text-decoration: line-through;
  text-decoration-color: var(--n-5);
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.badge-postponed {
  border-color: transparent;
  background: var(--accent-soft);
  color: var(--accent);
}
.badge-high {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 40%, transparent);
}

/* 悬停操作：历史未完成任务可移到今天（与今日页 ops 同款交互） */
.ops {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}
.task:hover .ops,
.task:focus-within .ops {
  opacity: 1;
}
@media (hover: none) {
  .ops {
    opacity: 1;
  }
}
.task .op {
  color: var(--n-6);
  font-size: 12px;
  height: 24px;
}
.task .op:hover {
  color: var(--n-9);
}

/* 统计卡 */
.stat-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 18px;
  margin-top: 18px;
}
@media (min-width: 820px) {
  .stat-grid {
    grid-template-columns: 1fr 1fr 2fr;
  }
}
.stat-label {
  font-size: 12px;
  color: var(--n-6);
}
.stat-num {
  font-size: 30px;
  line-height: 1.2;
  font-weight: 500;
  color: var(--n-10);
  font-variant-numeric: tabular-nums;
}
.unit {
  font-size: 14px;
  font-weight: 400;
  color: var(--n-7);
}
.stat-sub {
  font-size: 12px;
  color: var(--n-6);
}

/* 纯 CSS 柱状图 */
.chart {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  margin-top: 8px;
  flex: 1;
}
.col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.bar-wrap {
  height: 72px;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.bar {
  width: 16px;
  max-width: 60%;
  border-radius: var(--radius-md) var(--radius-md) 0 0;
  background: var(--n-4);
  transition: height 0.4s var(--ease);
}
.bar.today {
  background: var(--accent);
}
.bar-num {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--n-7);
  font-variant-numeric: tabular-nums;
}
.bar-date {
  font-size: 10px;
  color: var(--n-6);
}
</style>
