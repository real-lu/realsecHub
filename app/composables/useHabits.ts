/**
 * 习惯打卡状态管理：增删习惯、今日打卡/取消切换（当天可反悔）。
 * 连续天数与累计天数由服务端计算（todayDone/streak/total 随列表返回）。
 */

import { ref } from 'vue'
import { toast } from 'vue-sonner'

/** 习惯（与服务端 db.ts 同构，值不跨端导入）。 */
export interface Habit {
  id: number
  name: string
  timeMinutes: number | null
  createdAt: string
  todayDone: boolean
  streak: number
  total: number
}

export function useHabits() {
  const habits = ref<Habit[]>([])
  const loading = ref(false)
  const input = ref('')

  /** 拉取习惯列表（含今日状态与统计）。 */
  async function load() {
    loading.value = true
    try {
      const res = await $fetch<{ habits: Habit[] }>('/api/tools/daily-plan/habits')
      habits.value = res.habits
    } finally {
      loading.value = false
    }
  }

  /** 添加习惯。 */
  async function add() {
    const name = input.value.trim()
    if (!name) return
    try {
      const res = await $fetch<{ habit: Habit }>('/api/tools/daily-plan/habits', {
        method: 'POST',
        body: { name }
      })
      habits.value.push(res.habit)
      input.value = ''
    } catch {
      toast.error('添加失败，请重试')
    }
  }

  /** 删除习惯（打卡记录一并删除）。 */
  async function remove(habit: Habit) {
    await $fetch(`/api/tools/daily-plan/habits/${habit.id}`, { method: 'DELETE' })
    habits.value = habits.value.filter((h) => h.id !== habit.id)
  }

  /** 习惯改名（时间词重新解析，服务端返回的分区/时刻随之更新）。 */
  async function rename(habit: Habit, name: string) {
    const res = await $fetch<{ habit: Habit }>(`/api/tools/daily-plan/habits/${habit.id}`, {
      method: 'PATCH',
      body: { name }
    })
    await load()
    return res.habit
  }

  /** 今日打卡 / 取消切换，用服务端返回的最新状态整体替换。 */
  async function toggle(habit: Habit) {
    try {
      const res = await $fetch<{ habit: Habit }>(`/api/tools/daily-plan/habits/${habit.id}/toggle`, {
        method: 'POST'
      })
      const idx = habits.value.findIndex((h) => h.id === habit.id)
      if (idx >= 0) habits.value[idx] = res.habit
    } catch {
      toast.error('打卡失败，请重试')
    }
  }

  return { habits, loading, input, load, add, remove, toggle, rename }
}
