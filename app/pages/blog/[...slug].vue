<template>
  <main v-if="post" class="container-article article-page">
    <header class="article-head">
      <NuxtLink to="/blog" class="article-back">← 文章</NuxtLink>
      <h1 class="article-title">{{ post.title }}</h1>
      <div class="article-meta">
        <template v-if="post && '__imported' in post">
          <span class="article-date">{{ post.createdAt.slice(0, 10) }}</span>
          <span aria-hidden="true">·</span>
          <span class="kind-import">{{ docKind(post) }}</span>
          <template v-if="post.sourceUrl.startsWith('http')">
            <span aria-hidden="true">·</span>
            <a :href="post.sourceUrl" target="_blank" rel="noopener noreferrer" class="meta-link">查看原文</a>
          </template>
        </template>
        <template v-else>
          <span class="article-date">{{ post.date }}</span>
          <span aria-hidden="true">·</span>
          <span>原创</span>
        </template>
        <span aria-hidden="true">·</span>
        <ArticleFontControl />
      </div>
    </header>
    <div class="article-layout">
      <article class="prose article-body">
        <ContentRenderer v-if="post && !('__imported' in post)" :value="post" />
        <div v-else-if="post" v-html="post.html" />
      </article>
      <aside v-if="toc.length" class="toc-col" aria-label="目录">
        <p class="toc-title">目录</p>
        <ul>
          <li
            v-for="t in toc"
            :key="t.id"
            :class="[`toc-l${t.depth}`, { active: activeId === t.id }]"
          >
            <a :href="`#${t.id}`">{{ t.text }}</a>
          </li>
        </ul>
      </aside>
    </div>
  </main>
</template>

<script setup lang="ts">
import { nextTick, onMounted } from 'vue'
import { createError, queryCollection, useAsyncData, useHead, useRoute } from '#imports'
import { useArticleEnhance } from '~/composables/useArticleEnhance'
import { docKind, type ImportedFull } from '~/utils/docs'

const route = useRoute()
// 双来源：先查 content/blog 原创，查不到回落 docs_imports 收录文章
const { data: post } = await useAsyncData(`blog-${route.path}`, async () => {
  const own = await queryCollection('blog').path(route.path).first()
  if (own) return own
  const res = await $fetch<{ doc: Omit<ImportedFull, '__imported'> | null }>('/api/docs/by-slug', {
    params: { slug: route.path.replace(/^\/blog\//, '') }
  })
  if (!res.doc) return null
  return { __imported: true, ...res.doc } as ImportedFull
})
useHead(() => ({ title: post.value?.title || '文章' }))
if (!post.value) {
  throw createError({ statusCode: 404, statusMessage: '文章不存在' })
}

const { toc, activeId, enhance } = useArticleEnhance()
onMounted(async () => {
  await nextTick()
  enhance('.article-body')
})
</script>

<style scoped>
.article-page {
  padding-top: 96px; /* innei 实测 mt-[120px] 的呼吸感 */
  padding-bottom: 72px;
}
.article-head {
  margin-bottom: 48px;
}
/* eyebrow 返回行（innei 分类返回行的对应物） */
.article-back {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-6);
  margin-bottom: 28px;
  transition: color var(--dur) var(--ease);
}
.article-back:hover {
  color: var(--n-9);
}
/* H1：粗黑大标居中 + text-balance（阅读页比 hero 小一档） */
.article-title {
  font-family: var(--font-serif);
  font-size: 34px;
  line-height: 1.29;
  font-weight: 900;
  letter-spacing: -0.02em;
  color: var(--n-10);
  text-align: center;
  text-wrap: balance;
  margin: 0;
}
.article-meta {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-6);
}
.article-date {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}
/* 收录文章的「查看原文」 */
.meta-link {
  color: var(--n-6);
  transition: color var(--dur) var(--ease);
}
.meta-link:hover {
  color: var(--accent);
}

/* 双栏：正文居中（grid 三列，两侧弹性等宽）+ TOC 挂右侧弹性列（宽屏显示） */
.article-layout {
  display: grid;
  grid-template-columns: 1fr minmax(auto, 960px) 1fr;
  align-items: start;
}
.article-body {
  grid-column: 2;
  min-width: 0;
  max-width: 960px;
}
.toc-col {
  display: none;
}
@media (min-width: 1420px) {
  .toc-col {
    display: block;
    grid-column: 3;
    justify-self: start;
    width: 200px;
    padding-left: 40px;
    position: sticky;
    top: 96px;
    max-height: calc(100vh - 120px);
    overflow-y: auto;
  }
}
.toc-title {
  margin: 0 0 10px;
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.4;
  letter-spacing: 0.02em;
  color: var(--n-7);
}
.toc-col ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.toc-col li {
  border-left: 2px solid transparent;
}
.toc-col li a {
  display: block;
  padding: 5px 0 5px 12px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--n-7);
  transition: color var(--dur) var(--ease);
}
.toc-col li a:hover {
  color: var(--n-10);
}
.toc-col li.active {
  border-left-color: var(--accent);
}
.toc-col li.active > a {
  color: var(--accent);
}
.toc-col li.toc-l3 a {
  padding-left: 24px;
}
</style>
