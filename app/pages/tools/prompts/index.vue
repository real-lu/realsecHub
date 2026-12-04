<template>
  <main class="container-wide rise page" :class="{ guest: !loggedIn }">
    <!-- 1. 头部 -->
    <span class="eyebrow">Cards</span>
    <h1 class="page-title">知识卡片</h1>
    <p class="page-sub">提示词、方法与灵感集中存放：复制即存，AI 只整理格式不动语义，原文可回溯。</p>

    <!-- 2. 控制行：搜索 + 计数 + 收录 -->
    <div class="controls">
      <div class="search">
        <Search class="search-icon" />
        <Input v-model="q" placeholder="搜标题、描述、正文或标签…" class="search-input" />
        <Button v-if="q" variant="ghost" size="icon-xs" aria-label="清空搜索" @click="q = ''">
          <X />
        </Button>
      </div>
      <div class="controls-right">
        <span class="count">{{ totalCount }} 条</span>
        <Button v-if="loggedIn" variant="outline" @click="openGroupAdd">
          <Layers /> 新建集
        </Button>
        <Button v-if="loggedIn" @click="openAdd">
          <Plus /> 收录
        </Button>
      </div>
    </div>

    <!-- 类型过滤行：全部 / 提示词 / 方法 / 灵感 -->
    <div v-if="soloPrompts.length" class="kind-bar">
      <span class="bar-label">类型</span>
      <button class="tag-chip" :class="{ on: selectedKind === '' }" @click="selectedKind = ''">
        全部类型 <span class="tc-n">{{ kwSolo.length }}</span>
      </button>
      <button
        v-for="opt in KIND_OPTIONS"
        :key="opt.value"
        class="tag-chip"
        :class="{ on: selectedKind === opt.value }"
        @click="selectedKind = selectedKind === opt.value ? '' : opt.value"
      >
        {{ opt.label }} <span class="tc-n">{{ kindCounts[opt.value] }}</span>
      </button>
    </div>

    <!-- 3. 标签过滤行 -->
    <div v-if="tagList.length" class="tag-bar">
      <span class="bar-label">标签</span>
      <button class="tag-chip" :class="{ on: !selectedTag }" @click="selectedTag = ''">
        全部 <span class="tc-n">{{ scopeCount }}</span>
      </button>
      <button
        v-for="t in tagList"
        :key="t.tag"
        class="tag-chip"
        :class="{ on: selectedTag === t.tag }"
        @click="selectedTag = selectedTag === t.tag ? '' : t.tag"
      >
        {{ t.tag }} <span class="tc-n">{{ t.count }}</span>
      </button>
    </div>

    <!-- 4. 卡片网格：集卡片在前 + 散提示词跟随（同一网格混排） -->
    <div v-if="filteredGroups.length || filteredSolo.length" class="grid">
      <!-- 集卡片 -->
      <Card v-for="g in filteredGroups" :key="'g' + g.id" class="p-card g-card gap-0 p-4" @click="openGroupDetail(g)">
        <div class="card-head">
          <Layers class="g-ic" />
          <span class="card-title">{{ g.name }}</span>
          <span class="g-count">{{ stagesOf(g).length }} 阶段</span>
          <div class="ops" @click.stop>
            <Button variant="ghost" size="icon-xs" aria-label="编辑集" @click="openGroupEdit(g)">
              <Pencil />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label="删除集" class="del-btn" @click="openGroupDelete(g)">
              <Trash2 />
            </Button>
          </div>
        </div>
        <p v-if="g.description" class="card-desc">{{ g.description }}</p>
        <div class="g-stages">
          <span v-for="s in stagesOf(g).slice(0, 3)" :key="s.id" class="g-stage">{{ s.title }}</span>
          <span v-if="stagesOf(g).length > 3" class="g-stage more">+{{ stagesOf(g).length - 3 }}</span>
          <span v-if="!stagesOf(g).length" class="g-stage none">空集 · 点击添加阶段</span>
        </div>
        <div class="card-foot">
          <div class="card-tags">
            <Badge v-for="t in g.tags.slice(0, 3)" :key="t" variant="outline">{{ t }}</Badge>
          </div>
          <span class="card-date">{{ g.createdAt.slice(0, 10) }}</span>
        </div>
      </Card>

      <!-- 散提示词卡片 -->
      <Card v-for="p in filteredSolo" :key="p.id" class="p-card gap-0 p-4" @click="openDetail(p)">
        <div class="card-head">
          <Pin v-if="p.pinned" class="pin-flag" />
          <span class="card-title">{{ p.title }}</span>
          <Tooltip v-if="p.originalContent">
            <TooltipTrigger as-child>
              <span class="fmt-flag"><Sparkles /></span>
            </TooltipTrigger>
            <TooltipContent>AI 整理过格式，原文可恢复</TooltipContent>
          </Tooltip>
          <div class="ops" @click.stop>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button variant="ghost" size="icon-xs" aria-label="编辑" @click="openEdit(p)">
                  <Pencil />
                </Button>
              </TooltipTrigger>
              <TooltipContent>编辑</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button variant="ghost" size="icon-xs" :aria-label="p.pinned ? '取消置顶' : '置顶'" @click="togglePinned(p)">
                  <PinOff v-if="p.pinned" />
                  <Pin v-else />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{{ p.pinned ? '取消置顶' : '置顶' }}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button variant="ghost" size="icon-xs" aria-label="删除" class="del-btn" @click="openDelete(p)">
                  <Trash2 />
                </Button>
              </TooltipTrigger>
              <TooltipContent>删除</TooltipContent>
            </Tooltip>
          </div>
        </div>
        <p v-if="p.description" class="card-desc">{{ p.description }}</p>
        <div class="card-foot">
          <div class="card-tags">
            <Badge class="kind-badge">{{ KIND_LABEL[p.kind] }}</Badge>
            <Badge v-for="t in p.tags.slice(0, 3)" :key="t" variant="outline">{{ t }}</Badge>
            <Badge v-if="p.tags.length > 3" variant="outline">+{{ p.tags.length - 3 }}</Badge>
          </div>
          <span class="card-date">{{ p.updatedAt.slice(0, 10) }}</span>
        </div>
      </Card>
    </div>

    <!-- 5. 空态 -->
    <div v-else class="empty">
      <p class="empty-text">
        {{ hasFilter ? '没有找到匹配的卡片或集' : '✨ 还没有卡片，点右上角「收录」或「新建集」开始' }}
      </p>
      <Button v-if="hasFilter" variant="ghost" size="sm" @click="clearFilter">清空筛选</Button>
    </div>

    <!-- 6. 散提示词详情 Dialog（v-if 卸载式：关即销毁，避免多弹窗受控失灵） -->
    <PromptDetail
      v-if="detailOpen"
      v-model:open="detailOpen"
      :prompt="detailPrompt"
      :formatting="detailFormatting"
      :groups="groups"
      @edit="onDetailEdit"
      @remove="onDetailRemove"
      @format="onDetailFormat"
      @restore="onDetailRestore"
      @move-to="onDetailMoveTo"
    />

    <!-- 7. 收录/编辑/阶段编辑 Dialog -->
    <PromptEditor
      v-if="editorOpen"
      v-model:open="editorOpen"
      :editing="editing"
      :existing-tags="existingTags"
      :group="stageGroup"
      @saved="load"
    />

    <!-- 8. 新建/编辑集 Dialog -->
    <GroupEditor
      v-if="groupEditorOpen"
      v-model:open="groupEditorOpen"
      :editing="groupEditing"
      :existing-tags="existingTags"
      @saved="onGroupSaved"
    />

    <!-- 9. 集详情 Dialog -->
    <PromptGroupDetail
      v-if="groupDetailOpen"
      v-model:open="groupDetailOpen"
      :group="groupDetailTarget"
      :stages="groupStages"
      :busy-id="busyStageId"
      @edit-group="onGroupEditFromDetail"
      @remove-group="onGroupDeleteFromDetail"
      @add-stage="onAddStage"
      @edit-stage="onEditStage"
      @remove-stage="openDelete"
      @move-stage="onMoveStage"
      @format-stage="onFormatStage"
      @restore-stage="onRestoreStage"
      @detach-stage="onDetachStage"
    />

    <!-- 10. 删除确认（散提示词 / 集内阶段共用） -->
    <AlertDialog :open="!!deleting" @update:open="(v: boolean) => { if (!v) deleting = null }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>删除卡片？</AlertDialogTitle>
          <AlertDialogDescription>
            「{{ deleting?.title }}」将从库中移除（含留存的原始正文），此操作不可撤销。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction class="bg-destructive text-white hover:bg-destructive/90" @click="doRemove()">
            删除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <!-- 11. 恢复原格式确认（散提示词详情用） -->
    <AlertDialog :open="!!restoring" @update:open="(v: boolean) => { if (!v) restoring = null }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>恢复原格式？</AlertDialogTitle>
          <AlertDialogDescription>
            「{{ restoring?.title }}」的正文将回退为最初粘贴的原文，当前整理版会被替换；之后仍可随时重新整理。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction @click="doRestore()">恢复原文</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <!-- 12. 删除集确认 -->
    <AlertDialog :open="!!deletingGroup" @update:open="(v: boolean) => { if (!v) deletingGroup = null }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>删除提示词集？</AlertDialogTitle>
          <AlertDialogDescription>
            「{{ deletingGroup?.name }}」将被删除；集内 {{ deletingGroup ? stagesOf(deletingGroup).length : 0 }}
            个阶段不会删除，会自动变回散提示词出现在列表中。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction class="bg-destructive text-white hover:bg-destructive/90" @click="doRemoveGroup()">
            删除集
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>
</template>

<script lang="ts" setup>
import { useHead, useUserSession } from '#imports'
useHead({ title: '知识卡片' })
import { computed, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Layers, Pencil, Pin, PinOff, Plus, Search, Sparkles, Trash2, X } from '@lucide/vue'
import PromptDetail from '~/components/tools/prompts/PromptDetail.vue'
import PromptEditor from '~/components/tools/prompts/PromptEditor.vue'
import GroupEditor from '~/components/tools/prompts/GroupEditor.vue'
import PromptGroupDetail from '~/components/tools/prompts/PromptGroupDetail.vue'
import {
  KIND_LABEL,
  KIND_OPTIONS,
  usePrompts,
  type Prompt,
  type PromptGroup,
  type PromptKind
} from '~/composables/usePrompts'

// --- 1. 数据 ---
const { prompts, groups, load, remove, formatPrompt, applyFormat, restore, removeGroup, moveToGroup, moveStage } =
  usePrompts()
const q = ref('')
const selectedTag = ref('')
/** 类型过滤（空串 = 全部类型） */
const selectedKind = ref<PromptKind | ''>('')
/** 登录状态：访客只读（隐藏收录 / 新建集与卡片上的编辑类按钮）。 */
const { loggedIn } = useUserSession()

// --- 2. 派生 ---
/** 散提示词（不属于任何集，首页可独立成卡）。 */
const soloPrompts = computed(() => prompts.value.filter((p) => p.groupId === null))

/** 某集的阶段列表（按 stageOrder 升序）。 */
function stagesOf(g: PromptGroup): Prompt[] {
  return prompts.value
    .filter((p) => p.groupId === g.id)
    .slice()
    .sort((a, b) => a.stageOrder - b.stageOrder)
}

/** 关键词匹配散提示词（标题/描述/正文/标签）。 */
function soloMatchesKeyword(p: Prompt, kw: string): boolean {
  return (
    p.title.toLowerCase().includes(kw) ||
    p.description.toLowerCase().includes(kw) ||
    p.content.toLowerCase().includes(kw) ||
    p.tags.some((t) => t.toLowerCase().includes(kw))
  )
}

/** 关键词过滤后的散提示词；类型行计数、标签行范围都基于它。 */
const kwSolo = computed(() => {
  const kw = q.value.trim().toLowerCase()
  return kw ? soloPrompts.value.filter((p) => soloMatchesKeyword(p, kw)) : soloPrompts.value
})

/** 关键词过滤后的集（名称/描述/标签/阶段名）；集没有类型，不受类型筛选影响。 */
const kwGroups = computed(() => {
  const kw = q.value.trim().toLowerCase()
  if (!kw) return groups.value
  return groups.value.filter(
    (g) =>
      g.name.toLowerCase().includes(kw) ||
      g.description.toLowerCase().includes(kw) ||
      g.tags.some((t) => t.toLowerCase().includes(kw)) ||
      stagesOf(g).some((s) => s.title.toLowerCase().includes(kw))
  )
})

/** 类型 + 关键词过滤后的散卡片（不含标签条件，供标签行统计与计数）。 */
const kindSolo = computed(() =>
  selectedKind.value ? kwSolo.value.filter((p) => p.kind === selectedKind.value) : kwSolo.value
)

/** 大小写不敏感标签统计（display 取首个原样形式）。 */
function countTags(items: { tags: string[] }[]): Map<string, { tag: string; count: number }> {
  const map = new Map<string, { tag: string; count: number }>()
  for (const item of items) {
    for (const t of item.tags) {
      const k = t.toLowerCase()
      const cur = map.get(k)
      if (cur) cur.count++
      else map.set(k, { tag: t, count: 1 })
    }
  }
  return map
}

/** 编辑器标签联想用：全量标签，不受筛选影响。 */
const existingTags = computed(() =>
  [...countTags([...soloPrompts.value, ...groups.value]).values()]
    .sort((a, b) => b.count - a.count)
    .map((t) => t.tag)
)

/** 标签行：跟随当前类型 + 关键词范围；不含已选标签，避免选中一个后其他标签消失。 */
const tagList = computed(() =>
  [...countTags([...kindSolo.value, ...kwGroups.value]).values()].sort((a, b) => b.count - a.count)
)
/** 标签行「全部」的数字：当前范围内的散卡片 + 集。 */
const scopeCount = computed(() => kindSolo.value.length + kwGroups.value.length)

/** 各类型散卡片计数：跟随关键词，不受已选类型影响。 */
const kindCounts = computed(() => {
  const counts: Record<PromptKind, number> = { prompt: 0, method: 0, idea: 0 }
  for (const p of kwSolo.value) counts[p.kind]++
  return counts
})

/** 标签过滤（散提示词）。 */
const filteredSolo = computed(() => {
  if (!selectedTag.value) return kindSolo.value
  const sel = selectedTag.value.toLowerCase()
  return kindSolo.value.filter((p) => p.tags.some((t) => t.toLowerCase() === sel))
})

/** 标签过滤（集）。 */
const filteredGroups = computed(() => {
  if (!selectedTag.value) return kwGroups.value
  const sel = selectedTag.value.toLowerCase()
  return kwGroups.value.filter((g) => g.tags.some((t) => t.toLowerCase() === sel))
})

const totalCount = computed(() => filteredSolo.value.length + filteredGroups.value.length)

const hasFilter = computed(
  () => q.value.trim() !== '' || selectedTag.value !== '' || selectedKind.value !== ''
)

function clearFilter() {
  q.value = ''
  selectedTag.value = ''
  selectedKind.value = ''
}

/** 已选标签不在当前范围（切了类型或搜索词）时自动清掉，避免隐形过滤。 */
watch(tagList, (list) => {
  if (selectedTag.value && !list.some((t) => t.tag.toLowerCase() === selectedTag.value.toLowerCase())) {
    selectedTag.value = ''
  }
})

// --- 3. 编辑器（散提示词 / 集内阶段共用一个 PromptEditor） ---
const editorOpen = ref(false)
const editing = ref<Prompt | null>(null)
/** 阶段模式的集上下文（null = 散提示词模式） */
const stageGroupId = ref<number | null>(null)
/** 编辑器关闭后要回开的集详情 id（阶段编辑完回到集详情） */
const stageReturnGroupId = ref<number | null>(null)

/** PromptEditor 的 group prop（散模式 null）。 */
const stageGroup = computed(() => {
  const id = stageGroupId.value
  const g = id ? groups.value.find((x) => x.id === id) : null
  return g ? { id: g.id, name: g.name } : null
})

function openAdd() {
  editing.value = null
  stageGroupId.value = null
  stageReturnGroupId.value = null
  editorOpen.value = true
}

function openEdit(p: Prompt) {
  editing.value = p
  stageGroupId.value = null
  stageReturnGroupId.value = null
  editorOpen.value = true
}

/** 编辑器关闭（保存/取消都走 modelOpen=false）→ 有回开目标则重开集详情。 */
watch(editorOpen, (open) => {
  if (!open && stageReturnGroupId.value) {
    groupDetailId.value = stageReturnGroupId.value
    stageReturnGroupId.value = null
    groupDetailOpen.value = true
  }
})

/** 集详情内加阶段：关集详情 → 开阶段编辑器（保存后自动回开）。 */
function onAddStage() {
  if (!groupDetailTarget.value) return
  stageGroupId.value = groupDetailTarget.value.id
  stageReturnGroupId.value = stageGroupId.value
  editing.value = null
  groupDetailOpen.value = false
  editorOpen.value = true
}

/** 集详情内编辑阶段。 */
function onEditStage(p: Prompt) {
  if (!groupDetailTarget.value) return
  stageGroupId.value = groupDetailTarget.value.id
  stageReturnGroupId.value = groupDetailTarget.value.id
  editing.value = p
  groupDetailOpen.value = false
  editorOpen.value = true
}

// --- 4. 详情 ---
const detailOpen = ref(false)
const detailId = ref<number | null>(null)
/** 详情目标始终取列表最新记录（整理/恢复后自动刷新）。 */
const detailPrompt = computed(() => prompts.value.find((p) => p.id === detailId.value) ?? null)
const detailFormatting = ref(false)

function openDetail(p: Prompt) {
  detailId.value = p.id
  detailOpen.value = true
}

/** 详情内点编辑：关详情开编辑（editing 需非空快照；散提示词无集上下文）。 */
function onDetailEdit() {
  if (!detailPrompt.value) return
  editing.value = detailPrompt.value
  stageGroupId.value = null
  stageReturnGroupId.value = null
  detailOpen.value = false
  editorOpen.value = true
}

/** AI 整理：无状态转换 → 应用落库（原文首次留存）。 */
async function onDetailFormat() {
  const target = detailPrompt.value
  if (!target || detailFormatting.value) return
  detailFormatting.value = true
  try {
    const formatted = await formatPrompt(target.content)
    if (formatted === null) return
    const next = await applyFormat(target.id, formatted)
    if (next) toast.success('已整理格式，原文已留存可随时恢复')
  } finally {
    detailFormatting.value = false
  }
}

/** 删除：从详情进入（快照防 reka dismiss 清空引用）。 */
function onDetailRemove() {
  if (!detailPrompt.value) return
  pendingDelete = detailPrompt.value
  deleting.value = pendingDelete
  detailOpen.value = false
}

/** 详情内移入集：解绑变散 → 绑定集末位，跳转打开该集详情。 */
async function onDetailMoveTo(groupId: number) {
  const target = detailPrompt.value
  if (!target) return
  const g = groups.value.find((x) => x.id === groupId)
  const ok = await moveToGroup(target.id, groupId)
  if (ok) {
    toast.success(`已移入「${g?.name ?? '集'}」末位`)
    detailOpen.value = false
    groupDetailId.value = groupId
    groupDetailOpen.value = true
  }
}

// --- 5. 置顶 ---
async function togglePinned(p: Prompt) {
  try {
    await $fetch(`/api/tools/prompts/${p.id}`, { method: 'PATCH', body: { pinned: !p.pinned } })
    toast.success(p.pinned ? `已取消置顶「${p.title}」` : `已置顶「${p.title}」`)
    await load()
  } catch (e: unknown) {
    const m = e as { data?: { statusMessage?: string }; message?: string }
    toast.error(m?.data?.statusMessage ?? m?.message ?? '操作失败')
  }
}

// --- 6. 删除确认 ---
const deleting = ref<Prompt | null>(null)
/** 删除目标快照：reka dismiss 会先把 deleting 置 null，点击删除时改读这个。 */
let pendingDelete: Prompt | null = null

function openDelete(p: Prompt) {
  pendingDelete = p
  deleting.value = p
}

async function doRemove() {
  const target = pendingDelete
  pendingDelete = null
  if (!target) return
  try {
    await remove(target.id)
    toast.success(`已删除「${target.title}」`)
  } catch (e: unknown) {
    const m = e as { data?: { statusMessage?: string }; message?: string }
    toast.error(m?.data?.statusMessage ?? m?.message ?? '删除失败')
  }
}

// --- 7. 恢复原格式确认 ---
const restoring = ref<Prompt | null>(null)
/** 恢复目标快照：reka dismiss 会先把 restoring 置 null，确认时改读这个。 */
let pendingRestore: Prompt | null = null

function onDetailRestore() {
  if (!detailPrompt.value) return
  pendingRestore = detailPrompt.value
  restoring.value = pendingRestore
}

async function doRestore() {
  const target = pendingRestore
  pendingRestore = null
  restoring.value = null
  if (!target) return
  const next = await restore(target.id)
  if (next) toast.success('已恢复为最初原文')
}

// --- 8. 提示词集：编辑器 + 详情 + 删集确认 ---
const groupEditorOpen = ref(false)
const groupEditing = ref<PromptGroup | null>(null)
/** 集编辑器关闭后要回开的集详情 id */
const groupEditorReturn = ref<number | null>(null)

const groupDetailOpen = ref(false)
const groupDetailId = ref<number | null>(null)
/** 集详情目标始终取列表最新记录（阶段增删/排序后自动刷新）。 */
const groupDetailTarget = computed(() => groups.value.find((g) => g.id === groupDetailId.value) ?? null)
/** 当前集详情的阶段列表（按 stageOrder 升序）。 */
const groupStages = computed(() => (groupDetailTarget.value ? stagesOf(groupDetailTarget.value) : []))
/** 集内 AI 整理/恢复进行中的阶段 id。 */
const busyStageId = ref<number | null>(null)

function openGroupAdd() {
  groupEditing.value = null
  groupEditorReturn.value = null
  groupEditorOpen.value = true
}

function openGroupEdit(g: PromptGroup) {
  groupEditing.value = g
  groupEditorReturn.value = null
  groupEditorOpen.value = true
}

/** 集编辑器关闭 → 有回开目标则重开集详情。 */
watch(groupEditorOpen, (open) => {
  if (!open && groupEditorReturn.value) {
    groupDetailId.value = groupEditorReturn.value
    groupEditorReturn.value = null
    groupDetailOpen.value = true
  }
})

/** 集保存成功：先刷新数据再开集详情（新建引导加阶段 / 编辑回开），保证目标集已就位。 */
async function onGroupSaved(group: PromptGroup | null) {
  await load()
  if (group) {
    groupDetailId.value = group.id
    groupDetailOpen.value = true
  }
}

function openGroupDetail(g: PromptGroup) {
  groupDetailId.value = g.id
  groupDetailOpen.value = true
}

/** 集详情内编辑集信息：关详情开集编辑器，保存后回开。 */
function onGroupEditFromDetail() {
  if (!groupDetailTarget.value) return
  groupEditing.value = groupDetailTarget.value
  groupEditorReturn.value = groupDetailTarget.value.id
  groupDetailOpen.value = false
  groupEditorOpen.value = true
}

/** 集详情内删除集：关详情弹删集确认（快照防 dismiss 清空）。 */
function onGroupDeleteFromDetail() {
  if (!groupDetailTarget.value) return
  pendingDeleteGroup = groupDetailTarget.value
  deletingGroup.value = pendingDeleteGroup
  groupDetailOpen.value = false
}

const deletingGroup = ref<PromptGroup | null>(null)
/** 删集目标快照：reka dismiss 会先把 deletingGroup 置 null。 */
let pendingDeleteGroup: PromptGroup | null = null

function openGroupDelete(g: PromptGroup) {
  pendingDeleteGroup = g
  deletingGroup.value = g
}

async function doRemoveGroup() {
  const target = pendingDeleteGroup
  pendingDeleteGroup = null
  deletingGroup.value = null
  if (!target) return
  const n = stagesOf(target).length
  const ok = await removeGroup(target.id)
  if (ok) toast.success(n ? `已删除「${target.name}」，${n} 个阶段已变回散提示词` : `已删除「${target.name}」`)
}

// --- 9. 集内阶段操作（整理/恢复/排序/移出） ---
/** 阶段 AI 整理：无状态转换 → 应用落库（原文首次留存）。 */
async function onFormatStage(p: Prompt) {
  if (busyStageId.value !== null) return
  busyStageId.value = p.id
  try {
    const formatted = await formatPrompt(p.content)
    if (formatted === null) return
    const next = await applyFormat(p.id, formatted)
    if (next) toast.success(`「${p.title}」已整理格式，原文已留存`)
  } finally {
    busyStageId.value = null
  }
}

/** 阶段恢复原格式（集内直接执行不弹确认，原文留存机制可逆）。 */
async function onRestoreStage(p: Prompt) {
  if (busyStageId.value !== null) return
  busyStageId.value = p.id
  try {
    const next = await restore(p.id)
    if (next) toast.success(`「${p.title}」已恢复为最初原文`)
  } finally {
    busyStageId.value = null
  }
}

/** 阶段上移/下移：与相邻阶段交换排序。 */
function onMoveStage(p: Prompt, dir: -1 | 1) {
  moveStage(p, dir, groupStages.value)
}

/** 阶段移出集：变回散提示词。 */
async function onDetachStage(p: Prompt) {
  const ok = await moveToGroup(p.id, null)
  if (ok) toast.success(`「${p.title}」已移出集，变回散提示词`)
}

onMounted(load)
</script>

<style scoped>
.page {
  padding: 24px 24px 48px;
}

/* ===== 控制行 ===== */
.controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin: 14px 0 12px;
}
.search {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  max-width: 420px;
}
.search-icon {
  position: absolute;
  left: 10px;
  width: 15px;
  height: 15px;
  color: var(--n-6);
  pointer-events: none;
}
.search-input {
  padding-left: 32px;
  padding-right: 30px;
}
.search > button {
  position: absolute;
  right: 4px;
}
.controls-right {
  display: flex;
  align-items: center;
  gap: 12px;
}
.count {
  font-size: 13px;
  color: var(--n-6);
  white-space: nowrap;
}

/* ===== 类型过滤行（与标签行同款 chip，叠放时收紧间距） ===== */
.kind-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}
/* 卡片类型标：accent-soft 底（与工具箱 AI 徽标同款） */
.kind-badge {
  border-color: transparent;
  background: var(--accent-soft);
  color: var(--accent);
}

/* ===== 标签过滤行 ===== */
.tag-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 18px;
}
/* 筛选行标注：类型行和标签行用同款胶囊，靠这个标注区分维度 */
.bar-label {
  flex: 0 0 auto;
  min-width: 30px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--n-6);
  text-align: right;
}
.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 12px;
  border: 1px solid var(--n-3);
  border-radius: 999px;
  background: var(--n-2);
  color: var(--n-8);
  font-size: 12.5px;
  cursor: pointer;
  transition: border-color var(--dur) var(--ease), color var(--dur) var(--ease), background-color var(--dur) var(--ease);
}
.tag-chip:hover {
  border-color: var(--n-5);
}
.tag-chip.on {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--accent-soft);
}
.tc-n {
  font-size: 11px;
  color: var(--n-6);
  font-variant-numeric: tabular-nums;
}
.tag-chip.on .tc-n {
  color: var(--accent);
}

/* ===== 卡片网格 ===== */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 16px;
}
.p-card {
  cursor: pointer;
  transition: background-color var(--dur) var(--ease), border-color var(--dur) var(--ease);
}
.p-card:hover {
  background: var(--n-3);
}
/* ===== 集卡片 ===== */
.g-card {
  border-style: dashed;
}
.g-ic {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--accent);
}
.g-count {
  flex-shrink: 0;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}
.g-stages {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  min-height: 24px;
}
.g-stage {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border: 1px solid var(--n-3);
  border-radius: var(--radius-sm);
  background: var(--n-1);
  font-size: 12px;
  color: var(--n-7);
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.g-stage.more {
  color: var(--n-6);
}
.g-stage.none {
  border-style: dashed;
  color: var(--n-6);
}
.card-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pin-flag {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  color: var(--accent);
}
.card-title {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  font-size: 15px;
  color: var(--n-10);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fmt-flag {
  display: inline-flex;
  flex-shrink: 0;
  color: var(--accent);
  opacity: 0.85;
}
.fmt-flag svg {
  width: 13px;
  height: 13px;
}
.ops {
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}
.p-card:hover .ops {
  opacity: 1;
}
/* 访客：卡片上的编辑 / 置顶 / 删除整组不显示 */
.guest .ops {
  display: none;
}
.del-btn:hover {
  color: var(--destructive);
}
/* 描述完整展示，不截断 */
.card-desc {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--n-7);
  overflow-wrap: anywhere;
}
.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  /* 贴底对齐：描述行数不同时，同一排卡片的标签栏保持在同一高度 */
  margin-top: auto;
  padding-top: 10px;
}
.card-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}
.card-date {
  font-size: 12px;
  color: var(--n-6);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

/* ===== 空态 ===== */
.empty {
  text-align: center;
  padding: 72px 0;
}
.empty-text {
  color: var(--n-6);
  font-size: 14px;
  margin-bottom: 12px;
}
</style>
