<template>
  <!-- 1. 头部（固定行）：筛选标签 + 清空 + 管理分组 -->
  <div class="side-head">
    <span class="side-title">筛选标签</span>
    <span class="head-actions">
      <button v-if="hasSelected" class="clear-btn" @click="$emit('toggle', '全部')">× 清空</button>
      <Tooltip>
        <TooltipTrigger as-child>
          <button v-if="!readonly" class="clear-btn manage-btn" aria-label="管理分组" @click="$emit('manage')">
            <Settings2 />
          </button>
        </TooltipTrigger>
        <TooltipContent>管理分组</TooltipContent>
      </Tooltip>
    </span>
  </div>

  <!-- 2. 全部资源 -->
  <button class="all-row" :class="{ active: isAll }" @click="$emit('toggle', '全部')">
    <span>全部资源</span>
    <span class="cnt">{{ total }}</span>
  </button>

  <!-- 3. 分组折叠列表 -->
  <div class="cats">
    <div v-for="g in groups" :key="g.name" class="cat">
      <!-- 组头 -->
      <button
        class="cat-head"
        :class="{ open: isOpen(g.name), any: hasSelectedIn(g) }"
        @click="toggleCat(g.name)"
      >
        <component :is="iconOf(g.name)" class="cat-icon" />
        <span class="cat-name">{{ g.name }}</span>
        <span class="cnt">{{ g.count }}</span>
        <ChevronDown v-if="isOpen(g.name)" class="chev" />
        <ChevronRight v-else class="chev" />
      </button>

      <!-- 展开后的标签列表（左侧竖线层级） -->
      <div v-if="isOpen(g.name)" class="tags">
        <!-- 按组查看全部站点（显式指定 + 标签命中） -->
        <button
          class="browse-row"
          :class="{ active: groupFilter === g.name }"
          :title="groupFilter === g.name ? '退出该组浏览' : `查看「${g.name}」全部站点`"
          @click="$emit('filterGroup', groupFilter === g.name ? '' : g.name)"
        >
          <Eye class="browse-ic" />
          <span class="all-text">{{ groupFilter === g.name ? '退出组浏览' : '查看该组站点' }}</span>
          <span class="cnt">{{ g.count }}</span>
        </button>
        <div
          v-for="t in g.tags"
          :key="t.tag"
          class="tag-row"
          :class="{ active: selected.includes(t.tag) }"
          role="button"
          tabindex="0"
          @click="$emit('toggle', t.tag)"
        >
          <span class="tag-name">{{ t.tag }}</span>
          <span class="row-right">
            <span class="cnt">{{ t.count }}</span>
            <Tooltip>
              <TooltipTrigger as-child>
                <button
                  v-if="!readonly"
                  class="group-btn"
                  :aria-label="`重命名：${t.tag}`"
                  @click.stop="$emit('renameTag', t.tag)"
                >
                  <Pencil />
                </button>
              </TooltipTrigger>
              <TooltipContent>重命名标签</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger as-child>
                <button
                  v-if="!readonly"
                  class="group-btn"
                  :aria-label="`归组：${t.tag}`"
                  @click.stop="$emit('editGroup', t.tag)"
                >
                  <FolderInput />
                </button>
              </TooltipTrigger>
              <TooltipContent>{{ customTags.has(t.tag) ? '修改自定义分组' : '归入分组' }}</TooltipContent>
            </Tooltip>
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
/** 导航收藏侧栏（桌面 sticky 栏与移动 Sheet 抽屉共用），结构照 Frontend-Resource-Hub。 */
import { computed, ref } from 'vue'
import {
  Bot, BookOpen, Boxes, ChevronDown, ChevronRight, Code2, Container, Cpu, Eye,
  FlaskConical, FolderInput, LayoutGrid, Palette, Pencil, Server, Settings2, Sparkles, Users, Wrench
} from '@lucide/vue'

export interface SideGroup {
  name: string
  count: number
  tags: Array<{ tag: string; count: number }>
}

const props = defineProps<{
  total: number
  groups: SideGroup[]
  selected: string[]
  /** 有自定义分组归属的标签集合（控制归组钮提示与页面侧「清除」按钮显隐） */
  customTags?: Set<string>
  /** 当前组筛选（「查看该组站点」激活态显示） */
  groupFilter?: string
  /** 只读模式（访客）：隐藏管理 / 重命名 / 归组入口 */
  readonly?: boolean
}>()

defineEmits<{ toggle: [tag: string]; editGroup: [tag: string]; manage: []; filterGroup: [name: string]; renameTag: [tag: string] }>()

const customTags = computed(() => props.customTags ?? new Set<string>())

// --- 分组折叠（默认全收起；「其他」常开兜底，保证 AI 新标签可见） ---
const expanded = ref<Set<string>>(new Set(['其他']))

/** 该分组是否处于展开态。 */
const isOpen = (name: string) => expanded.value.has(name)
/** 切换分组折叠/展开。 */
function toggleCat(name: string) {
  const next = new Set(expanded.value)
  if (next.has(name)) next.delete(name)
  else next.add(name)
  expanded.value = next
}

const isAll = computed(() => props.selected.includes('全部'))
/** 是否处于筛选状态（显示清空按钮）。 */
const hasSelected = computed(() => props.selected.length > 1 || !props.selected.includes('全部'))
/** 该组内是否有被选中的筛选标签。 */
const hasSelectedIn = (g: SideGroup) => {
  const sel = props.selected.map((t) => t.toLowerCase())
  return g.tags.some((t) => sel.includes(t.tag.toLowerCase()))
}

// --- 组图标（名 → lucide；色走 scoped token） ---
const iconMap: Record<string, unknown> = {
  前端技术: Code2,
  动效特效: Sparkles,
  'UI 与素材': Palette,
  'AI 与 Agent': Bot,
  后端服务: Server,
  测试质量: FlaskConical,
  运维部署: Container,
  开发工具: Wrench,
  学习资源: BookOpen,
  社区平台: Users,
  其他: Boxes
}
/** 分组图标（未知组回落通用网格图标）。 */
const iconOf = (name: string) => iconMap[name] ?? LayoutGrid
</script>

<style scoped>
/* ===== 1. 头部（固定行） ===== */
.side-head {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
.side-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--n-9);
}
.clear-btn {
  border: none;
  background: transparent;
  font-size: 12px;
  color: var(--n-6);
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 6px;
}
.clear-btn:hover {
  color: var(--destructive);
  background: var(--n-3);
}
.head-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}
.manage-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  color: var(--n-6);
}
.manage-btn svg {
  width: 13px;
  height: 13px;
}
.manage-btn:hover {
  color: var(--accent);
}

/* ===== 2. 计数徽标（全行共用） ===== */
.cnt {
  font-size: 11px;
  color: var(--n-6);
  background: var(--n-3);
  border-radius: 999px;
  padding: 1px 7px;
  line-height: 1.4;
}

/* ===== 3. 全部资源行 ===== */
.all-row {
  flex-shrink: 0;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 10px;
  margin-bottom: 12px;
  font-size: 13.5px;
  border: 1px solid transparent;
  border-radius: var(--radius-lg);
  background: transparent;
  color: var(--n-8);
  cursor: pointer;
  transition: background-color var(--dur) var(--ease), border-color var(--dur) var(--ease);
}
.all-row:hover {
  background: var(--n-3);
}
.all-row.active {
  background: var(--n-3);
  border-color: var(--accent);
  color: var(--n-9);
  font-weight: 600;
}

/* ===== 4. 分组列表（唯一滚动区：面板高度超出在此滚动，标题/全部行固定） ===== */
.cats {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cat-head {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-lg);
  background: transparent;
  cursor: pointer;
  text-align: left;
  transition: background-color var(--dur) var(--ease), border-color var(--dur) var(--ease);
}
.cat-head:hover {
  background: var(--n-3);
}
.cat-head.any {
  background: var(--n-3);
  border-color: var(--accent);
}
.cat-head.any .cat-name,
.cat-head.any .cat-icon {
  color: var(--accent);
}
.cat-icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  color: var(--n-6);
}
.cat-name {
  flex: 1;
  font-size: 13px;
  font-weight: 500;
  color: var(--n-9);
}
.chev {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  color: var(--n-6);
}

/* ===== 5. 标签列表（左竖线层级） ===== */
.tags {
  margin-left: 14px;
  padding-left: 10px;
  border-left: 2px solid var(--n-3);
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 2px;
  margin-bottom: 4px;
}
.tag-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 8px;
  border: none;
  border-radius: var(--radius);
  background: transparent;
  color: var(--n-7);
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--dur) var(--ease);
}
.tag-row:hover {
  background: var(--n-3);
}
/* 按组查看全部站点入口（展开区首行，样式对齐 tag-row） */
.browse-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border: none;
  border-radius: var(--radius);
  background: transparent;
  color: var(--n-6);
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--dur) var(--ease);
}
.browse-row:hover {
  background: var(--n-3);
}
.browse-row.active {
  background: var(--n-3);
  color: var(--n-9);
}
.browse-ic {
  width: 13px;
  height: 13px;
}
.browse-text {
  flex: 1;
}
.tag-row.active {
  background: var(--n-3);
  color: var(--n-9);
  font-weight: 600;
}
.tag-row .tag-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.group-btn {
  display: none;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: var(--radius);
  background: transparent;
  color: var(--n-6);
  cursor: pointer;
  padding: 0;
}
.tag-row:hover .group-btn {
  display: inline-flex;
}
.group-btn:hover {
  background: var(--n-4);
  color: var(--accent);
}
.group-btn :deep(svg),
.group-btn svg {
  width: 13px;
  height: 13px;
}
</style>
