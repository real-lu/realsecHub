<template>
  <main class="container-wide rise page" :class="{ guest: !loggedIn }">
    <!-- 1. 头部 -->
    <span class="eyebrow">Bookmarks</span>
    <h1 class="page-title">导航收藏</h1>
    <p class="page-sub">粘贴网址一键收藏，AI 自动补全名称、描述与标签；标签过滤 + 搜索随取随用。</p>

    <!-- 2. 控制行：搜索 + 筛选(窄屏) + 添加 -->
    <div class="controls">
      <div class="search">
        <Search class="search-icon" />
        <Input v-model="q" placeholder="搜名称、描述或标签…" class="search-input" />
        <Button v-if="q" variant="ghost" size="icon-xs" aria-label="清空搜索" @click="q = ''">
          <X />
        </Button>
      </div>
      <div class="controls-right">
        <span class="count">{{ filtered.length }} / {{ links.length }} 条</span>
        <Sheet v-model:open="filterOpen">
          <SheetTrigger as-child>
            <Button variant="outline" size="sm" class="filter-btn">
              <SlidersHorizontal /> 筛选<template v-if="selectedCount"> · {{ selectedCount }}</template>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" class="w-72 overflow-y-auto">
            <SheetHeader>
              <SheetTitle>筛选标签</SheetTitle>
            </SheetHeader>
            <div class="sheet-body">
        <LinksSide :total="links.length" :groups="tagGroups" :selected="selectedTags" :custom-tags="customTagSet" :group-filter="groupFilter" :readonly="!loggedIn" @toggle="toggleTag" @edit-group="openGroupEdit" @manage="openManage" @filter-group="setGroupFilter" @rename-tag="openRenameTag" />
            </div>
          </SheetContent>
        </Sheet>
        <Button v-if="loggedIn" @click="openAdd">
          <Plus /> 添加网址
        </Button>
      </div>
    </div>

    <!-- 3. 左侧栏 + 主区 -->
    <div class="layout">
      <aside class="side">
        <LinksSide :total="links.length" :groups="tagGroups" :selected="selectedTags" :custom-tags="customTagSet" :group-filter="groupFilter" @toggle="toggleTag" @edit-group="openGroupEdit" @manage="openManage" @filter-group="setGroupFilter" @rename-tag="openRenameTag" />
      </aside>

      <div ref="mainEl" class="main" :class="{ 'fade-top': fadeTop, 'fade-bottom': fadeBottom }">
        <!-- 组浏览筛选条 -->
        <div v-if="groupFilter" class="group-browsing">
          <span>正在浏览「{{ groupFilter }}」组的站点</span>
          <Button variant="ghost" size="sm" @click="setGroupFilter('')">
            <X /> 退出
          </Button>
        </div>
        <!-- 卡片网格 -->
        <div v-if="filtered.length" class="grid">
      <Card v-for="l in filtered" :key="l.id" class="link-card gap-0 p-4">
        <div class="card-head">
          <LinkFavicon :src="l.favicon" :name="l.name" />
          <Pin v-if="l.pinned" class="pin-flag" />
          <a :href="l.url" target="_blank" rel="noopener noreferrer" class="card-name" :title="l.url">
            <span class="nm">{{ l.name }}</span>
            <ArrowUpRight class="link-icon" />
          </a>
          <div class="ops">
            <Tooltip>
              <TooltipTrigger as-child>
                <Button variant="ghost" size="icon-xs" aria-label="编辑" @click="openEdit(l)">
                  <Pencil />
                </Button>
              </TooltipTrigger>
              <TooltipContent>编辑</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button variant="ghost" size="icon-xs" :aria-label="l.pinned ? '取消置顶' : '置顶'" @click="togglePinned(l)">
                  <PinOff v-if="l.pinned" />
                  <Pin v-else />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{{ l.pinned ? '取消置顶' : '置顶' }}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button variant="ghost" size="icon-xs" aria-label="删除" @click="openDelete(l)">
                  <Trash2 />
                </Button>
              </TooltipTrigger>
              <TooltipContent>删除</TooltipContent>
            </Tooltip>
          </div>
        </div>
        <p class="card-desc" :title="l.description">{{ l.description || '—' }}</p>
        <div class="card-tags" v-if="l.tags.length">
          <Badge v-for="t in l.tags.slice(0, 3)" :key="t" variant="outline">{{ t }}</Badge>
          <Badge v-if="l.tags.length > 3" variant="outline">+{{ l.tags.length - 3 }}</Badge>
        </div>
      </Card>
    </div>

    <!-- 5. 空态 -->
        <div v-else class="empty">
          <p class="empty-text">{{ hasFilter ? '没有找到相关收藏' : '📌 还没有收藏，点右上角「添加网址」开始' }}</p>
          <Button v-if="hasFilter" variant="ghost" size="sm" @click="clearFilter">清空筛选</Button>
        </div>
      </div>
    </div>

    <!-- 6. 添加 / 编辑 Dialog -->
    <Dialog v-model:open="dialogOpen" @update:open="onDialogToggle">
      <DialogContent class="dialog-w">
        <DialogHeader>
          <DialogTitle>{{ editing ? '编辑收藏' : '添加网址' }}</DialogTitle>
          <DialogDescription>
            粘贴网址后自动 AI 补全；所有字段都可手动修改，AI 只是建议。
          </DialogDescription>
        </DialogHeader>

        <div class="form">
          <div class="field">
            <label class="f-label" for="f-url">网址 *</label>
            <div class="url-row">
              <Input id="f-url" v-model="form.url" placeholder="https://example.com" :disabled="!!editing" />
              <Button variant="secondary" size="sm" class="ai-btn" :disabled="!canAnalyze || analyzing" @click="analyze">
                <Loader2 v-if="analyzing" class="spin" />
                <Sparkles v-else />
                {{ analyzing ? '分析中' : 'AI 补全' }}
              </Button>
            </div>
            <p v-if="analyzeMsg" class="f-hint" :class="{ 'f-err': !aiOk }">{{ analyzeMsg }}</p>
          </div>

          <div class="field">
            <label class="f-label" for="f-name">名称 *</label>
            <Input id="f-name" v-model="form.name" placeholder="站点名称" :disabled="analyzing" />
          </div>

          <div class="field">
            <label class="f-label" for="f-desc">描述</label>
            <Textarea id="f-desc" v-model="form.description" rows="2" placeholder="一句话描述（可由 AI 生成）" :disabled="analyzing" />
          </div>

          <div class="field">
            <label class="f-label" for="f-tags">标签（逗号分隔）</label>
            <Input id="f-tags" v-model="form.tagsInput" list="tag-options" placeholder="如：工具, CSS, 免费" :disabled="analyzing" />
            <datalist id="tag-options">
              <option v-for="t in existingTags" :key="t" :value="t" />
            </datalist>
            <div v-if="formTags.length" class="form-chips">
              <span v-for="t in formTags" :key="t" class="form-chip" :class="{ new: isNewTag(t) }" :title="isNewTag(t) ? '新标签（收藏里还没有）' : ''">
                {{ t }}<span v-if="isNewTag(t)" class="new-dot">新</span>
                <button class="chip-x" aria-label="移除标签" @click="removeFormTag(t)">×</button>
              </span>
            </div>
          </div>

          <div class="field">
            <label class="f-label" for="f-group">分组</label>
            <Select v-model="groupChoice">
              <SelectTrigger id="f-group">
                <SelectValue placeholder="自动（按标签推断）" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">自动（按标签推断）</SelectItem>
                <SelectItem v-for="gn in selectableGroups" :key="gn" :value="gn">{{ gn }}</SelectItem>
              </SelectContent>
            </Select>
            <p v-if="groupChoice !== 'auto'" class="f-hint">该站固定归入所选组，不受标签推断影响</p>
          </div>

          <div class="field">
            <label class="pin-row">
              <Checkbox
                :model-value="form.pinned"
                @update:model-value="(v: boolean | 'indeterminate') => (form.pinned = v === true)"
              />
              <Pin class="pin-ic" />
              {{ editing ? '置顶（保存后生效）' : '收藏后置顶' }}
            </label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" @click="dialogOpen = false">取消</Button>
          <Button :disabled="!canSave" @click="save">{{ editing ? '保存修改' : '收藏' }}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 6b. 标签重命名 Dialog -->
    <Dialog v-model:open="renameTagOpen">
      <DialogContent class="dialog-w">
        <DialogHeader>
          <DialogTitle>重命名标签</DialogTitle>
          <DialogDescription>把「{{ renameTagOld }}」改为新名称，使用该标签的所有站点会同步更新。</DialogDescription>
        </DialogHeader>

        <div class="form">
          <div class="field">
            <label class="f-label" for="f-rename-tag">新标签名</label>
            <Input id="f-rename-tag" v-model="renameTagInput" placeholder="输入新名称" maxlength="30" @keyup.enter="confirmRenameTag" />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" @click="renameTagOpen = false">取消</Button>
          <Button :disabled="!renameTagInput.trim() || renameTagInput.trim() === renameTagOld" @click="confirmRenameTag">确认改名</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 7. 删除确认 -->
    <AlertDialog :open="!!deleting" @update:open="(v: boolean) => { if (!v) deleting = null }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>删除收藏？</AlertDialogTitle>
          <AlertDialogDescription>
            「{{ deleting?.name }}」将从收藏中移除，此操作不可撤销。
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

    <!-- 8. 标签归组 Dialog -->
    <Dialog v-model:open="groupEditOpen">
      <DialogContent class="dialog-w">
        <DialogHeader>
          <DialogTitle>标签分组</DialogTitle>
          <DialogDescription>把「{{ groupEditTag }}」归入某个分组；新组名保存后立即出现在侧栏。</DialogDescription>
        </DialogHeader>

        <div class="form">
          <div class="field">
            <label class="f-label" for="f-group">目标分组</label>
            <Select v-model="groupEditChoice">
              <SelectTrigger id="f-group" class="w-full">
                <SelectValue placeholder="选择分组" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="gn in groupChoices" :key="gn" :value="gn">{{ gn }}</SelectItem>
                <SelectItem value="__new__">新建分组…</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div v-if="showNewGroupInput" class="field">
            <label class="f-label" for="f-newgroup">新分组名</label>
            <Input id="f-newgroup" v-model="newGroupName" placeholder="如：效率、灵感" maxlength="20" />
          </div>
        </div>

        <DialogFooter class="gf">
          <Button
            v-if="groupEditTag && groupOverrides[groupEditTag]"
            variant="ghost"
            size="sm"
            class="clear-override"
            @click="clearGroupOverride"
          >
            清除自定义归属
          </Button>
          <div class="gf-right">
            <Button variant="ghost" @click="groupEditOpen = false">取消</Button>
            <Button :disabled="!canSaveGroup" @click="saveGroupEdit">保存</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 9. 分组管理 Dialog -->
    <Dialog v-model:open="manageOpen">
      <DialogContent class="dialog-w">
        <DialogHeader>
          <DialogTitle>管理分组</DialogTitle>
          <DialogDescription>
            重命名内置分组时组内标签转入新组；隐藏内置分组后组内标签归入「其他」，可随时恢复；删除自定义分组后组内标签恢复默认归属。
          </DialogDescription>
        </DialogHeader>

        <div class="mg-add">
          <template v-if="creating">
            <Input v-model="createInput" maxlength="20" class="mg-input" placeholder="新分组名" @keyup.enter="addGroup" />
            <Button size="sm" :disabled="!createInput.trim()" @click="addGroup">创建</Button>
            <Button size="sm" variant="ghost" @click="creating = false">取消</Button>
          </template>
          <Button v-else variant="outline" size="sm" @click="startCreate"><Plus /> 新增分组</Button>
        </div>

        <div class="mg-list">
          <draggable
            v-model="manageList"
            :item-key="(gn) => gn"
            handle=".mg-grip"
            :animation="150"
            tag="ul"
            class="mg-drag"
            @end="saveOrder"
          >
            <template #item="{ element: gn }">
              <li class="mg-row">
                <Tooltip>
                  <TooltipTrigger as-child>
                    <span class="mg-grip"><GripVertical /></span>
                  </TooltipTrigger>
                  <TooltipContent>拖拽排序</TooltipContent>
                </Tooltip>
                <template v-if="renaming === gn">
                  <Input v-model="renameInput" maxlength="20" class="mg-input" @keyup.enter="saveRename" />
                  <Button size="sm" :disabled="!renameInput.trim()" @click="saveRename">保存</Button>
                  <Button size="sm" variant="ghost" @click="renaming = ''">取消</Button>
                </template>
                <template v-else>
                  <span class="mg-name">
                    {{ gn }}
                    <span v-if="!isBuiltinGroup(gn)" class="mg-badge">自定义</span>
                  </span>
                  <span class="mg-cnt">{{ tagGroupsByName.get(gn)?.count ?? 0 }} 站</span>
                  <span class="mg-ops">
                    <template v-if="confirmDel === gn">
                      <span class="mg-confirm">{{ isBuiltinGroup(gn) ? hiddenConfirmText(gn) : '删除？' }}</span>
                      <Button size="sm" variant="destructive" @click="removeGroup(gn)">确认</Button>
                      <Button size="sm" variant="ghost" @click="confirmDel = ''">取消</Button>
                    </template>
                    <template v-else>
                      <Button variant="ghost" size="sm" @click="startRename(gn)">重命名</Button>
                      <Button v-if="gn !== '其他'" variant="ghost" size="sm" class="mg-del" @click="confirmDel = gn">
                        {{ isBuiltinGroup(gn) ? '隐藏' : '删除' }}
                      </Button>
                    </template>
                  </span>
                </template>
              </li>
            </template>
          </draggable>

          <!-- 其他：兜底分组，恒末固定不可拖拽 -->
          <div class="mg-row mg-other">
            <template v-if="renaming === '其他'">
              <Input v-model="renameInput" maxlength="20" class="mg-input" @keyup.enter="saveRename" />
              <Button size="sm" :disabled="!renameInput.trim()" @click="saveRename">保存</Button>
              <Button size="sm" variant="ghost" @click="renaming = ''">取消</Button>
            </template>
            <template v-else>
              <span class="mg-name">其他</span>
              <span class="mg-cnt">{{ tagGroupsByName.get('其他')?.count ?? 0 }} 站</span>
              <span class="mg-ops">
                <Button variant="ghost" size="sm" @click="startRename('其他')">重命名</Button>
              </span>
            </template>
          </div>
        </div>

        <div v-if="hiddenGroups.length" class="mg-hidden">
          <p class="mg-hidden-title">已隐藏分组</p>
          <div v-for="hn in hiddenGroups" :key="hn" class="mg-row">
            <span class="mg-name">{{ hn }}</span>
            <span class="mg-ops">
              <Button variant="ghost" size="sm" @click="restoreHidden(hn)">恢复</Button>
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" @click="manageOpen = false">完成</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </main>
</template>

<script lang="ts" setup>
import { useHead, useUserSession } from '#imports'
useHead({ title: '导航收藏' })
/** 登录状态：访客只读（隐藏添加网址、分组管理与卡片上的编辑类按钮）。 */
const { loggedIn } = useUserSession()
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import draggable from 'vuedraggable'
import { ArrowUpRight, GripVertical, Loader2, Pencil, Pin, PinOff, Plus, Search, SlidersHorizontal, Sparkles, Trash2, X } from '@lucide/vue'
import { categoryOf, groupTags, linkCategories } from '#shared/link-categories'
import LinkFavicon from '~/components/tools/links/LinkFavicon.vue'
import LinksSide, { type SideGroup } from '~/components/tools/links/LinksSide.vue'

/** 收藏记录（与 server/tools/links/db.ts 的 Link 结构一致）。 */
interface Link {
  id: number
  name: string
  url: string
  description: string
  tags: string[]
  favicon: string
  pinned: boolean
  createdAt: string
}

// --- 1. 状态 ---
const links = ref<Link[]>([])
const q = ref('')
const selectedTags = ref<string[]>(['全部'])
const dialogOpen = ref(false)
const editing = ref<Link | null>(null)
const deleting = ref<Link | null>(null)
/** 删除目标快照：reka dismiss 会先把 deleting 置 null，点击删除时改读这个。 */
let pendingDelete: Link | null = null
const analyzing = ref(false)
const analyzeMsg = ref('')
const aiOk = ref(false)
const filterOpen = ref(false)

// 标签自定义分组（覆盖 shared 配置；key=标签，value=组名）+ 显式自定义组 + 隐藏组 + 分组排序
const groupOverrides = ref<Record<string, string>>({})
const customGroups = ref<string[]>([])
const hiddenGroups = ref<string[]>([])
const groupOrder = ref<string[]>([])
const groupEditOpen = ref(false)
const groupEditTag = ref('')
const groupEditChoice = ref('')
const newGroupName = ref('')

// 标签重命名弹窗
const renameTagOpen = ref(false)
const renameTagOld = ref('')
const renameTagInput = ref('')

/** 空/重置表单工厂。 */
const emptyForm = () => ({ url: '', name: '', description: '', tagsInput: '', favicon: '', pinned: false })
const form = ref(emptyForm())
/** 表单分组选择（Select 哨兵值：'auto' = 按标签自动推断，避免空串 value） */
const groupChoice = ref('auto')
/** 分组下拉选项：全量可见组（含空组）+ 其他 */
const selectableGroups = computed(() => [...groupOrder.value, '其他'])

// --- 2. 派生 ---
/** 大小写不敏感合并统计：key 为小写，display 取库中首个原样形式。 */
const tagStats = computed(() => {
  const map = new Map<string, { display: string; count: number }>()
  for (const l of links.value) {
    for (const t of l.tags) {
      const k = t.toLowerCase()
      const cur = map.get(k)
      if (cur) cur.count++
      else map.set(k, { display: t, count: 1 })
    }
  }
  return map
})

/** 全部已有标签（display 原样形式，排序后）。 */
const existingTags = computed(() => [...tagStats.value.values()].map((v) => v.display).sort())

/** 侧栏分组数据：groupTags 合成（覆盖/自定义/隐藏/排序全考虑）。 */
const tagGroups = computed<SideGroup[]>(() =>
  groupTags(existingTags.value, groupOverrides.value, customGroups.value, hiddenGroups.value, groupOrder.value).map((g) => ({
    name: g.name,
    // 组计数 = 显式指定该组的站 + （未显式指定的站中）组内标签命中的站；显式指定不双计
    count: links.value.filter((l) =>
      l.group
        ? l.group === g.name
        : l.tags.some((t) => g.tags.some((x) => x.toLowerCase() === t.toLowerCase()))
    ).length,
    tags: g.tags.map((t) => ({ tag: t, count: tagStats.value.get(t.toLowerCase())?.count ?? 0 }))
  }))
)

/** 已设置自定义分组的标签集合。 */
const customTagSet = computed(() => new Set(Object.keys(groupOverrides.value)))

// 归组弹窗的选项：直接用侧栏当前分组序（已含排序/隐藏/自定义合成）+ 其他
const groupChoices = computed(() => {
  const names = tagGroups.value.map((g) => g.name)
  if (!names.includes('其他')) names.push('其他')
  return names
})

/** 是否显示「新建分组」输入（归组选项选了新建）。 */
const showNewGroupInput = computed(() => groupEditChoice.value === '__new__')

/** 归组弹窗保存按钮可用性。 */
const canSaveGroup = computed(() => {
  if (!groupEditTag.value) return false
  return showNewGroupInput.value ? newGroupName.value.trim().length > 0 : groupEditChoice.value !== ''
})

/** 当前选中的筛选标签数（「全部」为 0）。 */
const selectedCount = computed(() => (selectedTags.value.includes('全部') ? 0 : selectedTags.value.length))

/** 当前组筛选（侧栏「查看该组站点」入口；空串 = 未激活）。 */
const groupFilter = ref('')

/** 筛选后的卡片列表：组筛选（与标签筛选互斥）+ 名称/描述/标签关键词。 */
const filtered = computed(() => {
  let data = links.value
  const gf = groupFilter.value
  if (gf) {
    const gTagSet = new Set(
      (tagGroupsByName.value.get(gf)?.tags ?? []).map((t) => t.tag.toLowerCase())
    )
    data = data.filter((l) =>
      l.group ? l.group === gf : l.tags.some((t) => gTagSet.has(t.toLowerCase()))
    )
  }
  if (!selectedTags.value.includes('全部')) {
    const sel = selectedTags.value.map((t) => t.toLowerCase())
    data = data.filter((l) => l.tags.some((t) => sel.includes(t.toLowerCase())))
  }
  const kw = q.value.trim().toLowerCase()
  if (kw) {
    data = data.filter(
      (l) =>
        l.name.toLowerCase().includes(kw) ||
        l.description.toLowerCase().includes(kw) ||
        l.tags.some((t) => t.toLowerCase().includes(kw))
    )
  }
  return data
})

/** 是否处于筛选状态（用于显示清空按钮）。 */
const hasFilter = computed(() => q.value.trim() !== '' || !selectedTags.value.includes('全部') || !!groupFilter.value)

/** 表单标签输入框内容 → 标签数组。 */
const formTags = computed(() =>
  form.value.tagsInput.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
)

/** 是否库中没有的新标签。 */
const isNewTag = (t: string) => !existingTags.value.some((e) => e.toLowerCase() === t.toLowerCase())

/** URL 合法才可触发 AI 分析。 */
const canAnalyze = computed(() => /^https?:\/\/\S+$/.test(form.value.url.trim()))
/** 保存按钮可用性：URL 合法 + 名称非空 + 不在分析中。 */
const canSave = computed(() => canAnalyze.value && form.value.name.trim() !== '' && !analyzing.value)

// --- 3. 交互 ---
/** 进入/退出某组浏览（与标签筛选互斥：选组即清标签）。 */
function setGroupFilter(name: string) {
  groupFilter.value = name
  if (name) selectedTags.value = ['全部']
}

/** 单选筛选标签：点新标签替换当前选择，再点同一个取消回「全部」；同时退出组浏览。 */
function toggleTag(tag: string) {
  if (tag !== '全部' && groupFilter.value) groupFilter.value = ''
  if (tag === '全部') {
    selectedTags.value = ['全部']
    return
  }
  selectedTags.value = selectedTags.value.includes(tag) ? ['全部'] : [tag]
}

/** 清空关键词、标签与组筛选。 */
function clearFilter() {
  q.value = ''
  selectedTags.value = ['全部']
  groupFilter.value = ''
}

/** 打开新增弹窗（空表单，分组回自动）。 */
function openAdd() {
  editing.value = null
  form.value = emptyForm()
  groupChoice.value = 'auto'
  analyzeMsg.value = ''
  dialogOpen.value = true
}

/** 打开编辑弹窗（预填现有内容，不触发自动分析）。 */
function openEdit(l: Link) {
  editing.value = l
  form.value = {
    url: l.url,
    name: l.name,
    description: l.description,
    tagsInput: l.tags.join(', '),
    favicon: l.favicon,
    pinned: l.pinned
  }
  groupChoice.value = l.group || 'auto'
  analyzeMsg.value = ''
  dialogOpen.value = true
}

/** 弹窗关闭时终止分析态。 */
function onDialogToggle(open: boolean) {
  if (!open) analyzing.value = false
}

/** 调 analyze 端点：抓页面 + AI 补全表单（名称/描述/标签/favicon）。 */
async function analyze() {
  const url = form.value.url.trim()
  if (!canAnalyze.value) return
  analyzing.value = true
  analyzeMsg.value = ''
  try {
    const res = await $fetch<{ name: string; description: string; tags: string[]; favicon: string; aiOk: boolean; message: string }>(
      '/api/tools/links/analyze',
      { method: 'POST', body: { url } }
    )
    form.value.name = res.name
    form.value.description = res.description
    form.value.favicon = res.favicon
    if (res.tags.length) form.value.tagsInput = res.tags.join(', ')
    aiOk.value = res.aiOk
    analyzeMsg.value = res.message || (res.aiOk ? 'AI 已补全，可自行调整' : '')
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : '分析失败'
    analyzeMsg.value = `分析失败：${msg.slice(0, 80)}，可重试或手动填写`
    aiOk.value = false
  } finally {
    analyzing.value = false
  }
}

/** 从表单里移除一个标签。 */
function removeFormTag(t: string) {
  form.value.tagsInput = formTags.value.filter((x) => x !== t).join(', ')
}

/** 保存表单（有 editing 走编辑 PATCH，否则新增 POST）。 */
async function save() {
  if (!canSave.value) return
  const body = {
    url: form.value.url.trim(),
    name: form.value.name.trim(),
    description: form.value.description.trim(),
    tags: formTags.value,
    favicon: form.value.favicon,
    pinned: form.value.pinned,
    group: groupChoice.value === 'auto' ? '' : groupChoice.value
  }
  try {
    if (editing.value) {
      await $fetch(`/api/tools/links/${editing.value.id}`, { method: 'PATCH', body })
      toast.success('已保存修改')
    } else {
      await $fetch('/api/tools/links', { method: 'POST', body })
      toast.success('已收藏')
      // 选了组时把主标签同步归入该组：标签树与站点分组一致，避免「站已进组、标签却挂在其他」的割裂。
      // 主标签已属该组（覆盖或配置命中）则不写覆盖；失败静默（站点分组已正确）。
      const firstTag = formTags.value[0]
      if (body.group && firstTag) {
        const display = tagStats.value.get(firstTag.toLowerCase())?.display ?? firstTag
        const curGroup = groupOverrides.value[display] ?? categoryOf(display)?.name
        if (curGroup !== body.group) {
          try {
            await $fetch('/api/tools/links/tag-groups', {
              method: 'PUT',
              body: { tag: display, groupName: body.group }
            })
          } catch {
            // 归组失败不阻断收藏主流程
          }
        }
      }
    }
    dialogOpen.value = false
    await load()
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

/** 记录删除目标并弹确认框（快照防 reka dismiss 清空引用）。 */
function openDelete(l: Link) {
  pendingDelete = l
  deleting.value = l
}

/** 置顶 / 取消置顶（置顶组排在最前，组内保持 id 原序）。 */
async function togglePinned(l: Link) {
  try {
    await $fetch(`/api/tools/links/${l.id}`, { method: 'PATCH', body: { pinned: !l.pinned } })
    toast.success(l.pinned ? `已取消置顶「${l.name}」` : `已置顶「${l.name}」`)
    await load()
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

/** 目标读 openDelete 时的快照（点击瞬间 reka dismiss 已把 deleting 置 null）。 */
async function doRemove() {
  const target = pendingDelete
  pendingDelete = null
  if (!target) return
  try {
    await $fetch(`/api/tools/links/${target.id}`, { method: 'DELETE' })
    toast.success(`已删除「${target.name}」`)
    await load()
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

// --- 4. 请求 ---
/** 全量拉取：站点列表 + 分组状态（覆盖/自定义/隐藏/排序）。 */
async function load() {
  const [res, gm] = await Promise.all([
    $fetch<{ links: Link[] }>('/api/tools/links'),
    $fetch<{
      mappings: Array<{ tag: string; groupName: string }>
      groups: string[]
      hidden: string[]
      order: string[]
    }>('/api/tools/links/tag-groups')
  ])
  links.value = res.links
  groupOverrides.value = Object.fromEntries(gm.mappings.map((m) => [m.tag, m.groupName]))
  customGroups.value = gm.groups
  hiddenGroups.value = gm.hidden
  groupOrder.value = gm.order
}

// --- 5. 标签归组 ---
/** 打开标签归组弹窗（预选当前归属：覆盖 > 配置 > 其他）。 */
function openGroupEdit(tag: string) {
  groupEditTag.value = tag
  newGroupName.value = ''
  // 预选当前归属：自定义覆盖 > 静态配置 > 其他
  groupEditChoice.value = groupOverrides.value[tag] ?? categoryOf(tag)?.name ?? '其他'
  groupEditOpen.value = true
}

/** 保存标签归组（选已有组或输入新组名）。 */
async function saveGroupEdit() {
  if (!canSaveGroup.value) return
  const tag = groupEditTag.value
  const gn = showNewGroupInput.value ? newGroupName.value.trim() : groupEditChoice.value
  try {
    await $fetch('/api/tools/links/tag-groups', { method: 'PUT', body: { tag, groupName: gn } })
    groupOverrides.value = { ...groupOverrides.value, [tag]: gn }
    toast.success(`「${tag}」已归入「${gn}」`)
    groupEditOpen.value = false
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

/** 清除该标签的自定义分组，恢复配置默认归属。 */
async function clearGroupOverride() {
  const tag = groupEditTag.value
  try {
    await $fetch('/api/tools/links/tag-groups', { method: 'PUT', body: { tag, groupName: '' } })
    const next = { ...groupOverrides.value }
    delete next[tag]
    groupOverrides.value = next
    toast.success(`「${tag}」已恢复默认分组`)
    groupEditOpen.value = false
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

// --- 5b. 标签重命名 ---
/** 打开重命名弹窗（预填当前标签名）。 */
function openRenameTag(tag: string) {
  renameTagOld.value = tag
  renameTagInput.value = tag
  renameTagOpen.value = true
}

/** 确认改名：全库替换后刷新（重名/不存在由服务端校验并 toast）。 */
async function confirmRenameTag() {
  const oldName = renameTagOld.value
  const newName = renameTagInput.value.trim()
  if (!oldName || !newName || oldName === newName) return
  try {
    const res = await $fetch<{ ok: boolean; renamed: number }>('/api/tools/links/tags/rename', {
      method: 'PUT',
      body: { oldName, newName }
    })
    toast.success(`「${oldName}」已更名为「${newName}」，${res.renamed} 个站点同步更新`)
    renameTagOpen.value = false
    await load()
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

// --- 6. 分组管理 ---
const manageOpen = ref(false)
const renaming = ref('')
const renameInput = ref('')
const confirmDel = ref('')
const creating = ref(false)
const createInput = ref('')
/** 管理面板内的拖拽列表（不含「其他」，恒末固定） */
const manageList = ref<string[]>([])
const tagGroupsByName = computed(() => new Map(tagGroups.value.map((g) => [g.name, g])))

/** 是否内置组（含「其他」，不可真删）。 */
const isBuiltinGroup = (name: string) => name === '其他' || linkCategories.some((c) => c.name === name)

function openManage() {
  // 全量可见组（含无站点命中的空配置组）；GET order 已剔除「其他」与隐藏组。
  // 不能用 tagGroups 初始化：它只含有标签命中的组，会与服务端校验的全量集合不一致导致 400。
  manageList.value = [...groupOrder.value]
  creating.value = false
  renaming.value = ''
  confirmDel.value = ''
  manageOpen.value = true
}

/** 隐藏确认文案：空组不提「N 站归入其他」。 */
function hiddenConfirmText(name: string): string {
  const n = tagGroupsByName.value.get(name)?.count ?? 0
  return n > 0 ? `隐藏？${n} 站将归入其他` : '隐藏？（组内暂无站点）'
}

/** 拖放结束即保存全量顺序；失败回滚为服务端状态。 */
async function saveOrder() {
  try {
    await $fetch('/api/tools/links/tag-groups/order', { method: 'PUT', body: { order: manageList.value } })
    groupOrder.value = [...manageList.value]
    toast.success('分组顺序已更新')
  } catch (e: unknown) {
    toast.error(errMsg(e))
    await load()
  }
}

/** 进入某组的重命名态。 */
function startRename(name: string) {
  renaming.value = name
  renameInput.value = name
  confirmDel.value = ''
}

/** 保存分组重命名（自定义组直接改，内置组批量写标签覆盖）。 */
async function saveRename() {
  const oldName = renaming.value
  const newName = renameInput.value.trim()
  if (!oldName || !newName) return
  try {
    await $fetch('/api/tools/links/tag-groups/rename', { method: 'PUT', body: { oldName, newName } })
    toast.success(`「${oldName}」已更名为「${newName}」`)
    renaming.value = ''
    await load()
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

/** 进入新建分组态。 */
function startCreate() {
  creating.value = true
  createInput.value = ''
  renaming.value = ''
  confirmDel.value = ''
}

/** 创建自定义空组（重名由服务端校验）。 */
async function addGroup() {
  const name = createInput.value.trim()
  if (!name) return
  try {
    await $fetch('/api/tools/links/tag-groups/create', { method: 'POST', body: { name } })
    toast.success(`已创建分组「${name}」，可通过标签行归组放入标签`)
    creating.value = false
    await load()
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

/** 内置组 = 隐藏（标签落其他，可恢复）；自定义组 = 真删除。 */
async function removeGroup(name: string) {
  try {
    const res = await $fetch<{ ok: boolean; hidden: boolean }>('/api/tools/links/tag-groups/delete', {
      method: 'DELETE',
      body: { groupName: name }
    })
    toast.success(res.hidden ? `已隐藏「${name}」，组内标签归入「其他」` : `已删除分组「${name}」，组内标签恢复默认归属`)
    confirmDel.value = ''
    await load()
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

/** 恢复被隐藏的内置组。 */
async function restoreHidden(name: string) {
  try {
    await $fetch('/api/tools/links/tag-groups/restore', { method: 'POST', body: { name } })
    toast.success(`已恢复「${name}」`)
    await load()
  } catch (e: unknown) {
    toast.error(errMsg(e))
  }
}

/** 提取后端错误信息（优先 statusMessage）。 */
function errMsg(e: unknown): string {
  const m = e as { data?: { statusMessage?: string }; message?: string }
  return m?.data?.statusMessage ?? m?.message ?? '请求失败'
}

// --- 7. 卡片区滚动渐隐 ---
const mainEl = ref<HTMLElement | null>(null)
const fadeTop = ref(false)
const fadeBottom = ref(false)

/** 顶缘在已下滚时渐隐、底缘在可滚动未触底时渐隐；触底/回顶/内容不满一屏自动关闭。 */
function updateMainFade() {
  const el = mainEl.value
  if (!el) {
    fadeTop.value = false
    fadeBottom.value = false
    return
  }
  const canScroll = el.scrollHeight > el.clientHeight + 4
  fadeTop.value = el.scrollTop > 8
  fadeBottom.value = canScroll && el.scrollTop + el.clientHeight < el.scrollHeight - 48
}

onMounted(() => {
  updateMainFade()
  mainEl.value?.addEventListener('scroll', updateMainFade, { passive: true })
  window.addEventListener('resize', updateMainFade, { passive: true })
})
watch(
  () => filtered.value.length,
  () => nextTick(updateMainFade)
)

onMounted(load)
</script>

<style scoped>
/* ===== 1. 页面骨架：应用式双面板（页面不滚，两栏各自内滚） ===== */
.page {
  padding: 24px 24px 16px;
  height: calc(100vh - 72px); /* header 高 */
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.page > * {
  flex-shrink: 0;
}

/* ===== 2. 控制行 ===== */
.controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin: 14px 0 14px;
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
/* 窄屏才显示筛选抽屉按钮 */
.filter-btn {
  display: none;
}
@media (max-width: 1023px) {
  .filter-btn {
    display: inline-flex;
  }
}

/* ===== 3. 布局：两栏等高固定，各自内滚 ===== */
.layout {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: stretch;
  gap: 20px;
}
.side {
  width: 240px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  padding: 14px;
  border: 1px solid var(--n-3);
  border-radius: var(--radius-lg);
  background: var(--n-2);
}
.main {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding: 16px;
  background: var(--n-2);
  border: 1px solid var(--n-3);
  border-radius: var(--radius-lg);
}
/* 双缘渐隐：mask 直接淡出边缘卡片像素（露出面板底色，非叠色覆盖），随滚动状态自动启停 */
.main.fade-bottom {
  -webkit-mask-image: linear-gradient(180deg, #000 calc(100% - 44px), transparent);
  mask-image: linear-gradient(180deg, #000 calc(100% - 44px), transparent);
}
.main.fade-top {
  -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 24px, #000 100%);
  mask-image: linear-gradient(180deg, transparent 0, #000 24px, #000 100%);
}
.main.fade-top.fade-bottom {
  -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 24px, #000 calc(100% - 44px), transparent);
  mask-image: linear-gradient(180deg, transparent 0, #000 24px, #000 calc(100% - 44px), transparent);
}
@media (max-width: 1023px) {
  .page {
    height: auto;
    overflow: visible;
  }
  .side {
    display: none;
  }
}

/* ===== 4. 卡片网格 ===== */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}
.link-card {
  transition: background-color var(--dur) var(--ease);
}
.link-card:hover {
  background: var(--n-3);
}
.card-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.pin-flag {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  color: var(--accent);
}
.card-name {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  flex: 1;
  font-weight: 600;
  font-size: 15px;
  color: var(--n-9);
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
}
.card-name .nm {
  overflow: hidden;
  text-overflow: ellipsis;
}
.link-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: var(--n-6);
  transition: color var(--dur) var(--ease);
}
.card-name:hover {
  color: var(--accent);
}
.card-name:hover .link-icon {
  color: var(--accent);
}
.ops {
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}
/* 访客：卡片上的编辑 / 置顶 / 删除整组不显示 */
.guest .ops {
  display: none;
}
.link-card:hover .ops {
  opacity: 1;
}
.card-desc {
  margin-top: 10px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--n-7);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 39px;
}
.card-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

/* ===== 5. 空态 ===== */
.empty {
  text-align: center;
  padding: 64px 0;
}
.empty-text {
  color: var(--n-6);
  font-size: 14px;
  margin-bottom: 12px;
}

/* ===== 7. 分组管理 ===== */
.mg-add {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--n-3);
}
.mg-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mg-drag {
  display: flex;
  flex-direction: column;
  gap: 2px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.mg-grip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 22px;
  flex-shrink: 0;
  border: none;
  background: transparent;
  padding: 0;
  border-radius: var(--radius);
  color: var(--n-6);
  cursor: grab;
}
.mg-grip:active {
  cursor: grabbing;
}
.mg-grip:hover {
  color: var(--accent);
}
.mg-grip svg {
  width: 12px;
  height: 12px;
}
.mg-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 4px;
  border-radius: var(--radius);
}
.mg-row:hover {
  background: var(--n-3);
}
.mg-name {
  flex: 1;
  min-width: 0;
  font-size: 13.5px;
  color: var(--n-9);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mg-badge {
  font-size: 10.5px;
  color: var(--accent);
  border: 1px solid var(--accent);
  border-radius: 999px;
  padding: 0 6px;
  margin-left: 4px;
  vertical-align: 1px;
}
.mg-cnt {
  font-size: 12px;
  color: var(--n-6);
  flex-shrink: 0;
}
.mg-ops {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
.mg-confirm {
  font-size: 12px;
  color: var(--destructive);
}
.mg-del:hover {
  color: var(--destructive) !important;
}
.mg-input {
  flex: 1;
  height: 30px;
  font-size: 13px;
}
.mg-hidden {
  border-top: 1px dashed var(--n-3);
  padding-top: 8px;
  margin-top: 6px;
}
.mg-hidden-title {
  font-size: 12px;
  color: var(--n-6);
  margin-bottom: 4px;
}

/* ===== 6. Dialog 表单 ===== */
.sheet-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  margin-top: 4px;
}
.gf {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.gf-right {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
.clear-override {
  color: var(--n-6);
}
.form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 2px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.f-label {
  font-size: 12.5px;
  color: var(--n-7);
}
.f-hint {
  font-size: 12px;
  color: var(--n-6);
}
.f-err {
  color: var(--destructive);
}
.url-row {
  display: flex;
  gap: 8px;
}
.url-row > :first-child {
  flex: 1;
}
.ai-btn {
  white-space: nowrap;
}
.spin {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
/* 组浏览筛选条 */
.group-browsing {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  margin-bottom: 12px;
  border: 1px solid var(--n-3);
  border-radius: var(--radius);
  background: var(--n-2);
  font-size: 13px;
  color: var(--foreground);
}
/* 置顶勾选行：复选框 + 图标 + 文案横排，颜色走 token */
.pin-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 13px;
  color: var(--foreground);
}
.pin-ic {
  width: 14px;
  height: 14px;
  opacity: 0.7;
}
.form-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}
.form-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 10px;
  font-size: 12.5px;
  border-radius: 999px;
  border: 1px solid var(--n-3);
  color: var(--n-8);
  background: var(--n-2);
}
.form-chip.new {
  border-color: var(--accent);
}
.new-dot {
  font-size: 10.5px;
  color: var(--accent);
}
.chip-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--n-6);
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
}
.chip-x:hover {
  background: var(--n-4);
  color: var(--n-9);
}
</style>
