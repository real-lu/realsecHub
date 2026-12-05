<template>
  <section v-if="days.length" class="github-section" aria-labelledby="github-heading">
    <h2 id="github-heading" class="github-heading">GitHub</h2>

    <div class="heatmap-card">
      <div class="heatmap-head">
        <div>
          <h3 class="heatmap-title">贡献热力图</h3>
          <p class="heatmap-stats">
            过去一年 <strong>{{ stats.total }}</strong> 次贡献 ·
            <strong>{{ stats.activeDays }}</strong> 个活跃日 · 最长连续
            <strong>{{ stats.longestStreak }}</strong> 天
          </p>
        </div>
        <a class="profile-link" href="https://github.com/real-lu" target="_blank" rel="noopener noreferrer">
          @real-lu <span aria-hidden="true">↗</span>
        </a>
      </div>

      <div class="heatmap-scroll">
        <div class="heatmap-layout">
          <div class="month-row" :style="{ gridTemplateColumns: `repeat(${columns.length}, 14px)` }">
            <span
              v-for="month in monthLabels"
              :key="`${month.column}-${month.label}`"
              class="month-label"
              :style="{ gridColumn: month.column + 1 }"
            >
              {{ month.label }}
            </span>
          </div>

          <div class="weekday-column">
            <span class="weekday-label" style="grid-row: 2">Mon</span>
            <span class="weekday-label" style="grid-row: 4">Wed</span>
            <span class="weekday-label" style="grid-row: 6">Fri</span>
          </div>

          <div class="day-grid" role="presentation">
            <span
              v-for="day in flatDays"
              :key="day.key"
              class="day-cell"
              :class="`level-${day.level}`"
              :title="day.title"
            />
          </div>
        </div>
      </div>

      <div class="heatmap-footer">
        <span>{{ stats.firstDate }} — {{ stats.lastDate }}</span>
        <span class="legend">
          少
          <span class="day-cell level-0" />
          <span class="day-cell level-1" />
          <span class="day-cell level-2" />
          <span class="day-cell level-3" />
          <span class="day-cell level-4" />
          多
        </span>
      </div>
    </div>

    <a class="view-github" href="https://github.com/real-lu" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
      </svg>
      View GitHub
    </a>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAsyncData } from '#imports'

interface ContributionDay {
  date: string
  count: number
  level: number
}

interface ContributionResponse {
  total: number
  activeDays: number
  longestStreak: number
  firstDate: string
  lastDate: string
  days: ContributionDay[]
}

interface FlatDay {
  key: string
  level: number
  title: string
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const { data } = await useAsyncData('github-contributions', () =>
  $fetch<ContributionResponse>('/api/github/contributions')
)

/** 稳定解析 YYYY-MM-DD 为本地日期，避免 UTC 解析导致星期偏移。 */
function parseDate(value: string): Date {
  const [year = 2000, month = 1, day = 1] = value.split('-').map(Number)
  return new Date(year!, month! - 1, day!)
}

const days = computed(() => data.value?.days ?? [])
const stats = computed(() =>
  data.value ?? { total: 0, activeDays: 0, longestStreak: 0, firstDate: '', lastDate: '' }
)

/** 把连续日期按周分列，首尾缺失的星期用空位补齐。 */
const columns = computed(() => {
  const weeks: (ContributionDay | null)[][] = []
  let currentWeek: (ContributionDay | null)[] = []
  for (const day of days.value) {
    if (!currentWeek.length) {
      const leadingDays = parseDate(day.date).getDay()
      currentWeek = Array.from({ length: leadingDays }, () => null)
    }
    currentWeek.push(day)
    if (currentWeek.length === 7) {
      weeks.push(currentWeek)
      currentWeek = []
    }
  }
  if (currentWeek.length) weeks.push([...currentWeek, ...Array.from({ length: 7 - currentWeek.length }, () => null)])
  return weeks
})

/** 展开为 7 行 × N 列的一维格子，方便 Vue 渲染。 */
const flatDays = computed(() =>
  columns.value.flatMap((week, columnIndex) =>
    week.map((day, rowIndex) => ({
      key: day?.date ?? `${columnIndex}-${rowIndex}`,
      level: day?.level ?? 0,
      title: day ? `${day.date} · ${day.count} 次贡献` : ''
    }))
  )
)

/** 在月份变化的那一列上方放置月份标签。 */
const monthLabels = computed(() => {
  const labels: { column: number; label: string }[] = []
  let lastMonth = -1
  columns.value.forEach((week, columnIndex) => {
    const firstDay = week.find(Boolean)
    if (!firstDay) return
    const month = parseDate(firstDay.date).getMonth()
    const daysInSameMonth = week.filter((day) => day && parseDate(day.date).getMonth() === month).length
    if (month !== lastMonth && daysInSameMonth >= 4) labels.push({ column: columnIndex, label: MONTH_NAMES[month]! })
    lastMonth = month
  })
  return labels
})
</script>

<style scoped>
.github-section {
  max-width: var(--w-main);
  margin: 0 auto;
  padding: 12px 24px 10px;
  text-align: center;
}

.github-heading {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--n-10);
}

.heatmap-card {
  width: min(840px, 100%);
  margin: 24px auto 0;
  padding: 24px 28px;
  border: 1px solid color-mix(in srgb, var(--n-5) 24%, transparent);
  border-radius: 14px;
  background: color-mix(in srgb, var(--n-2) 58%, transparent);
  text-align: left;
}

.heatmap-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
}

.heatmap-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--n-10);
}

.heatmap-stats {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--n-6);
}

.heatmap-stats strong {
  color: var(--n-10);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.profile-link {
  flex-shrink: 0;
  color: var(--accent);
  font-size: 13px;
  transition: opacity var(--dur) var(--ease);
}

.profile-link:hover {
  opacity: 0.72;
}

.heatmap-scroll {
  margin-top: 24px;
  overflow-x: auto;
  display: flex;
  justify-content: center;
  padding-bottom: 6px;
}

.heatmap-layout {
  display: grid;
  grid-template-columns: 36px max-content;
  gap: 5px 8px;
  width: max-content;
  width: max-content;
}

.month-row {
  grid-column: 2;
  display: grid;
  align-items: end;
  height: 18px;
}

.month-label {
  font-size: 9px;
  color: var(--n-6);
  white-space: nowrap;
}

.weekday-column {
  display: grid;
  grid-template-rows: repeat(7, 12px);
  gap: 2px;
}

.weekday-label {
  font-size: 10px;
  line-height: 12px;
  color: var(--n-6);
}

.day-grid {
  display: grid;
  grid-auto-flow: column;
  grid-template-rows: repeat(7, 12px);
  grid-auto-columns: 12px;
  gap: 2px;
}

.day-cell {
  width: 12px;
  height: 12px;
  border: 1px solid color-mix(in srgb, var(--n-5) 46%, transparent);
  border-radius: 3px;
  background: var(--n-2);
}

.day-cell.level-1 { background: color-mix(in srgb, var(--accent) 24%, transparent); }
.day-cell.level-2 { background: color-mix(in srgb, var(--accent) 46%, transparent); }
.day-cell.level-3 { background: color-mix(in srgb, var(--accent) 72%, transparent); }
.day-cell.level-4 { background: var(--accent); }

.heatmap-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin-top: 14px;
  color: var(--n-6);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.legend {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.legend .day-cell {
  width: 10px;
  height: 10px;
}

.view-github {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  margin-top: 26px;
  padding: 10px 20px;
  border: 1px solid color-mix(in srgb, var(--n-5) 24%, transparent);
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--n-2) 52%, transparent);
  color: var(--n-8);
  font-size: 14px;
  font-weight: 600;
  transition: border-color var(--dur) var(--ease), color var(--dur) var(--ease), background var(--dur) var(--ease);
}

.view-github:hover {
  border-color: color-mix(in srgb, var(--accent) 36%, transparent);
  background: color-mix(in srgb, var(--accent-soft) 68%, transparent);
  color: var(--accent);
}

.view-github svg {
  width: 18px;
  height: 18px;
}

@media (max-width: 720px) {
  .github-section {
    padding-left: 16px;
    padding-right: 16px;
  }

  .heatmap-card {
    padding: 20px;
  }

  .heatmap-head {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }
}
</style>
