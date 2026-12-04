/**
 * 灵感速记状态管理：随手记（多行 = 多条，语音由宿主组件先填输入框）、
 * 一键转今日待办、消化/删除。
 */

import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

/** 灵感（与服务端 db.ts 同构，值不跨端导入）。 */
export interface Idea {
  id: number
  content: string
  status: 'open' | 'done'
  createdAt: string
}

/** 本地时区今天的 YYYY-MM-DD。 */
function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function useIdeas() {
  const ideas = ref<Idea[]>([])
  const loading = ref(false)
  const input = ref('')
  const doneExpanded = ref(false)

  const openIdeas = computed(() => ideas.value.filter((i) => i.status === 'open'))
  const doneIdeas = computed(() => ideas.value.filter((i) => i.status === 'done'))

  /** 拉取全部灵感。 */
  async function load() {
    loading.value = true
    try {
      const res = await $fetch<{ ideas: Idea[] }>('/api/tools/daily-plan/ideas')
      ideas.value = res.ideas
    } finally {
      loading.value = false
    }
  }

  /** 新增一条灵感（成功返回 true）。 */
  async function addOne(content: string): Promise<boolean> {
    const c = content.trim()
    if (!c) return false
    const res = await $fetch<{ idea: Idea }>('/api/tools/daily-plan/ideas', {
      method: 'POST',
      body: { content: c }
    })
    ideas.value.unshift(res.idea)
    return true
  }

  /** 提交输入框内容（可多行，一行一条）。 */
  async function add() {
    const lines = input.value
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    if (!lines.length) return
    try {
      for (const line of lines) await addOne(line)
      input.value = ''
    } catch {
      toast.error('灵感记失败了，再试一次')
    }
  }

  /** 一键转成今日待办：先建任务，成功后灵感标记已处理。 */
  async function toToday(idea: Idea) {
    try {
      await $fetch('/api/tools/daily-plan/tasks', {
        method: 'POST',
        body: { date: localToday(), tasks: [{ name: idea.content.slice(0, 200) }] }
      })
      await setStatus(idea, 'done')
      toast.success('已加入今日待办')
    } catch {
      toast.error('转入失败，请重试')
    }
  }

  /** 状态流转（消化 / 恢复）。 */
  async function setStatus(idea: Idea, status: 'open' | 'done') {
    const res = await $fetch<{ idea: Idea }>(`/api/tools/daily-plan/ideas/${idea.id}`, {
      method: 'PATCH',
      body: { status }
    })
    const idx = ideas.value.findIndex((i) => i.id === idea.id)
    if (idx >= 0) ideas.value[idx] = res.idea
  }

  /** 删除灵感。 */
  async function remove(idea: Idea) {
    await $fetch(`/api/tools/daily-plan/ideas/${idea.id}`, { method: 'DELETE' })
    ideas.value = ideas.value.filter((i) => i.id !== idea.id)
  }

  return {
    ideas,
    loading,
    input,
    doneExpanded,
    openIdeas,
    doneIdeas,
    load,
    add,
    toToday,
    setStatus,
    remove
  }
}
