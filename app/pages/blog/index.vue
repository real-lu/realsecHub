<template>
  <main class="container-wide rise" style="padding: 80px 24px 40px">
    <div class="blog-head">
      <div>
        <h1 class="page-title">Writing</h1>
        <p class="page-sub" style="margin: 8px 0 0">我写的，和收来的好文章。</p>
      </div>
      <Button v-if="loggedIn" variant="outline" @click="importOpen = true">
        <Globe style="width: 14px; height: 14px" /> 收录文章
      </Button>
    </div>

    <!-- 来源筛选：全部 / 原创 / 收录 -->
    <Tabs v-model="filter" class="blog-filter" default-value="all">
      <TabsList>
        <TabsTrigger value="all">全部 {{ rows.length }}</TabsTrigger>
        <TabsTrigger value="own">原创 {{ counts.own }}</TabsTrigger>
        <TabsTrigger value="imported">收录 {{ counts.imported }}</TabsTrigger>
      </TabsList>
    </Tabs>

    <div v-if="filtered.length" class="timeline">
      <span class="tl-rail" aria-hidden="true" />
      <span class="tl-progress" aria-hidden="true" />
      <ul class="tl-list">
        <li
          v-for="(r, i) in filtered"
          :key="r.key"
          class="tl-item"
          :class="{ 'has-del': r.imported && loggedIn }"
        >
          <span class="tl-index" :class="{ 'tl-first': i === 0 }">
            {{ String(i + 1).padStart(2, '0') }}
          </span>
          <NuxtLink :to="r.path" class="post-row">
            <span class="post-row-main">
              <h3 class="post-title">{{ r.title }}</h3>
              <span class="row-kind" :class="{ 'kind-import': r.imported }">{{ r.kind }}</span>
            </span>
            <span class="post-date">{{ ago(r.at) }}</span>
          </NuxtLink>
          <button
            v-if="r.imported && loggedIn"
            class="doc-del"
            type="button"
            aria-label="删除这条收录"
            @click="askDelete(r.imported)"
          >
            <X style="width: 14px; height: 14px" />
          </button>
        </li>
      </ul>
    </div>
    <p v-else style="color: var(--n-7)">这里还没有内容：往 content/blog/ 放 Markdown，或登录后收录一篇。</p>

    <!-- 删除收录确认 -->
    <AlertDialog v-model:open="delOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>删除这条收录？</AlertDialogTitle>
          <AlertDialogDescription>
            《{{ pendingDel?.title }}》会被移除；原文还在原网址，随时可以重新收录。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>先留着</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="confirmDelete"
          >
            删除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <ImportDocDialog v-model:open="importOpen" @imported="refreshImports" />
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { queryCollection, useAsyncData, useHead, useUserSession } from '#imports'
import { Globe, X } from '@lucide/vue'
import { toast } from 'vue-sonner'
import ImportDocDialog from '~/components/blog/ImportDocDialog.vue'
import { docKind, type ImportedMeta } from '~/utils/docs'

useHead({ title: '博客' })
/** 登录状态：访客只读（隐藏收录与删除入口）。 */
const { loggedIn } = useUserSession()

// 双来源：content/blog 原创 + docs_imports 收录，统一成一种行按时间倒序
const { data: posts } = await useAsyncData('blog-list', () =>
  queryCollection('blog').order('date', 'DESC').all()
)
const { data: imported, refresh: refreshImports } = await useAsyncData('docs-imports', () =>
  $fetch<{ docs: ImportedMeta[] }>('/api/docs/list')
)

/** 列表行：原创与收录归一 */
interface Row {
  key: string
  path: string
  title: string
  at: Date
  kind: string
  imported?: ImportedMeta
}
const rows = computed<Row[]>(() => {
  const own: Row[] = (posts.value || []).map((p) => ({
    key: p.path,
    path: p.path,
    title: p.title,
    at: new Date(p.date),
    kind: '原创'
  }))
  const imp: Row[] = (imported.value?.docs || []).map((d) => ({
    key: `/blog/${d.slug}`,
    path: `/blog/${d.slug}`,
    title: d.title,
    at: new Date(d.createdAt.replace(' ', 'T')), // SQLite 的空格分隔 Safari 解析不稳
    kind: docKind(d),
    imported: d
  }))
  return [...own, ...imp].sort((a, b) => b.at.getTime() - a.at.getTime())
})

const filter = ref<'all' | 'own' | 'imported'>('all')
const counts = computed(() => ({
  own: rows.value.filter((r) => !r.imported).length,
  imported: rows.value.filter((r) => r.imported).length
}))
const filtered = computed(() =>
  rows.value.filter((r) =>
    filter.value === 'all' ? true : filter.value === 'own' ? !r.imported : !!r.imported
  )
)

/** 相对时间（innei 式） */
function ago(at: Date) {
  const diff = Date.now() - at.getTime()
  const d = Math.floor(diff / 86400000)
  if (d <= 0) return '今天'
  if (d < 7) return `${d} 天前`
  if (d < 30) return `${Math.floor(d / 7)} 周前`
  if (d < 365) return `${Math.floor(d / 30)} 个月前`
  return `${Math.floor(d / 365)} 年前`
}

/** 收录弹层开关 */
const importOpen = ref(false)

/** 请求删除收录：记下目标并弹确认框。 */
const delOpen = ref(false)
const pendingDel = ref<ImportedMeta | null>(null)
function askDelete(d: ImportedMeta) {
  pendingDel.value = d
  delOpen.value = true
}

/** 确认删除：DELETE 端点 → 刷新列表。 */
const deleting = ref(false)
async function confirmDelete() {
  const target = pendingDel.value
  if (!target || deleting.value) return
  deleting.value = true
  try {
    await $fetch(`/api/docs/${target.slug}`, { method: 'DELETE' })
    toast.success('已删除')
    await refreshImports()
  } catch (e: unknown) {
    const m = e as { data?: { statusMessage?: string }; message?: string }
    toast.error(m?.data?.statusMessage ?? '删除失败，稍后再试')
  } finally {
    deleting.value = false
  }
}
</script>

<style scoped>
.blog-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}
.blog-filter {
  margin-top: 28px;
}
.timeline {
  margin-top: 20px;
  max-width: 840px; /* 宽幅下的阅读列限宽 */
}
.post-title {
  font-family: var(--font-serif);
  font-size: 15px;
  font-weight: 400;
  color: var(--n-9);
  margin: 0;
  transition: color var(--dur) var(--ease);
}
.post-row:hover .post-title { color: var(--accent); }
.post-date {
  color: var(--n-6);
  font-size: 12px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
/* 收录行的删除钮：悬停出现，行尾预留位置免得压住日期 */
.tl-item.has-del .post-row {
  padding-right: 36px;
}
.doc-del {
  position: absolute;
  right: 0;
  top: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: var(--radius);
  background: var(--n-2);
  color: var(--n-6);
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--dur) var(--ease), color var(--dur) var(--ease), background-color var(--dur) var(--ease);
}
.tl-item:hover .doc-del,
.doc-del:focus-visible {
  opacity: 1;
}
.doc-del:hover {
  background: var(--n-3);
  color: var(--destructive);
}
</style>
