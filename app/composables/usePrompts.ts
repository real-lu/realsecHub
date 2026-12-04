/**
 * 知识卡片状态管理：CRUD + AI 格式整理（预览）/ 应用整理版 / 恢复原格式。
 * 原文可回溯：originalContent 非空 = content 为整理版，restore 一键回退。
 */

import { ref } from 'vue'
import { toast } from 'vue-sonner'

/** 卡片类型：提示词（可执行模板）/ 方法（经验、流程、步骤）/ 灵感（零散点子）。 */
export type PromptKind = 'prompt' | 'method' | 'idea'

/** 类型选项（录入选择与列表过滤共用一份顺序）。 */
export const KIND_OPTIONS: { value: PromptKind; label: string }[] = [
  { value: 'prompt', label: '提示词' },
  { value: 'method', label: '方法' },
  { value: 'idea', label: '灵感' }
]

/** 类型 → 显示名。 */
export const KIND_LABEL: Record<PromptKind, string> = {
  prompt: '提示词',
  method: '方法',
  idea: '灵感'
}

/** 卡片（与服务端 db.ts 同构，值不跨端导入）。 */
export interface Prompt {
  id: number
  title: string
  content: string
  /** 最初粘贴原文；空串 = 从未整理过 */
  originalContent: string
  description: string
  tags: string[]
  pinned: boolean
  /** 卡片类型 */
  kind: PromptKind
  /** 归属集 id；null = 散提示词 */
  groupId: number | null
  /** 集内排序（小在前） */
  stageOrder: number
  createdAt: string
  updatedAt: string
}

/** 提示词集（多阶段提示词的聚合壳）。 */
export interface PromptGroup {
  id: number
  name: string
  description: string
  tags: string[]
  createdAt: string
}

/** 新增/更新入参（与端点 body 对齐）。 */
export interface PromptSaveInput {
  title: string
  content: string
  originalContent?: string
  description?: string
  tags?: string[]
  pinned?: boolean
  /** 卡片类型；缺省为提示词 */
  kind?: PromptKind
  groupId?: number
}

export function usePrompts() {
  const prompts = ref<Prompt[]>([])
  const groups = ref<PromptGroup[]>([])
  const loading = ref(false)

  /** 拉取全部提示词 + 集（一次并行，页面两份数据同步刷新）。 */
  async function load() {
    loading.value = true
    try {
      const [p, g] = await Promise.all([
        $fetch<{ prompts: Prompt[] }>('/api/tools/prompts'),
        $fetch<{ groups: PromptGroup[] }>('/api/tools/prompts/groups')
      ])
      prompts.value = p.prompts
      groups.value = g.groups
    } finally {
      loading.value = false
    }
  }

  /** 新增提示词（成功返回 true；写操作统一重拉，排序按 updated_at 变化）。 */
  async function create(input: PromptSaveInput): Promise<boolean> {
    try {
      const res = await $fetch<{ prompt: Prompt }>('/api/tools/prompts', { method: 'POST', body: input })
      await load() // 排序按 updated_at，重拉保证顺序正确
      return true
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return false
    }
  }

  /** 编辑提示词（按传入字段 PATCH，成功返回 true）。 */
  async function update(id: number, patch: Partial<PromptSaveInput>): Promise<boolean> {
    try {
      const res = await $fetch<{ prompt: Prompt }>(`/api/tools/prompts/${id}`, { method: 'PATCH', body: patch })
      await load()
      return true
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return false
    }
  }

  /** 删除提示词。 */
  async function remove(id: number) {
    await $fetch(`/api/tools/prompts/${id}`, { method: 'DELETE' })
    prompts.value = prompts.value.filter((p) => p.id !== id)
  }

  /** AI 无状态整理：正文进 → 结构化 Markdown 出（不落库，采用与否由调用方定）。 */
  async function formatPrompt(content: string): Promise<string | null> {
    try {
      const res = await $fetch<{ formatted: string }>('/api/tools/prompts/format', {
        method: 'POST',
        body: { content }
      })
      return res.formatted
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return null
    }
  }

  /** 应用整理版落库（原文只在首次整理时留存）。 */
  async function applyFormat(id: number, formatted: string): Promise<Prompt | null> {
    try {
      const res = await $fetch<{ prompt: Prompt }>(`/api/tools/prompts/${id}/apply-format`, {
        method: 'POST',
        body: { formatted }
      })
      await load()
      return res.prompt
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return null
    }
  }

  /** 恢复原格式（content 回最初原文）。 */
  async function restore(id: number): Promise<Prompt | null> {
    try {
      const res = await $fetch<{ prompt: Prompt }>(`/api/tools/prompts/${id}/restore`, { method: 'POST' })
      await load()
      return res.prompt
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return null
    }
  }

  // --- 提示词集 ---

  /** 新建集（成功返回记录）。 */
  async function createGroup(name: string, description: string, tags: string[]): Promise<PromptGroup | null> {
    try {
      const res = await $fetch<{ group: PromptGroup }>('/api/tools/prompts/groups', {
        method: 'POST',
        body: { name, description, tags }
      })
      await load()
      return res.group
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return null
    }
  }

  /** 编辑集信息。 */
  async function updateGroup(id: number, patch: { name: string; description: string; tags: string[] }): Promise<boolean> {
    try {
      await $fetch(`/api/tools/prompts/groups/${id}`, { method: 'PATCH', body: patch })
      await load()
      return true
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return false
    }
  }

  /** 删除集（子项自动变回散提示词）。 */
  async function removeGroup(id: number): Promise<boolean> {
    try {
      await $fetch(`/api/tools/prompts/groups/${id}`, { method: 'DELETE' })
      await load()
      return true
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return false
    }
  }

  /** 移入集（追加末位）/ 移出集（groupId=null）。 */
  async function moveToGroup(id: number, groupId: number | null): Promise<boolean> {
    try {
      await $fetch(`/api/tools/prompts/${id}`, { method: 'PATCH', body: { groupId } })
      await load()
      return true
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return false
    }
  }

  /** 集内上移/下移：与相邻阶段交换 stage_order（两次 PATCH 后重拉）。 */
  async function moveStage(target: Prompt, dir: -1 | 1, ordered: Prompt[]): Promise<boolean> {
    const idx = ordered.findIndex((p) => p.id === target.id)
    const neighbor = dir === -1 ? ordered[idx - 1] : ordered[idx + 1]
    if (!neighbor) return false
    try {
      await $fetch(`/api/tools/prompts/${target.id}`, {
        method: 'PATCH',
        body: { stageOrder: neighbor.stageOrder }
      })
      await $fetch(`/api/tools/prompts/${neighbor.id}`, {
        method: 'PATCH',
        body: { stageOrder: target.stageOrder }
      })
      await load()
      return true
    } catch (e: unknown) {
      toast.error(errMsg(e))
      return false
    }
  }

  /** 提取后端错误信息（优先 statusMessage）。 */
  function errMsg(e: unknown): string {
    const m = e as { data?: { statusMessage?: string }; message?: string }
    return m?.data?.statusMessage ?? m?.message ?? '请求失败'
  }

  return {
    prompts,
    groups,
    loading,
    load,
    create,
    update,
    remove,
    formatPrompt,
    applyFormat,
    restore,
    createGroup,
    updateGroup,
    removeGroup,
    moveToGroup,
    moveStage
  }
}
