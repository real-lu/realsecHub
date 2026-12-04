<template>
  <main class="container chef-page">
    <span class="eyebrow">AI 工具</span>
    <h1 class="page-title">私人厨师</h1>
    <p class="page-sub">拍下你的食材，AI 厨师帮你找菜谱（识图 + 联网搜索）。</p>

    <!-- 对话区 -->
    <div ref="chatBox" class="chat-box" @scroll="onChatScroll">
      <p v-if="!messages.length" class="chat-empty">
        🍳 还没有对话。发一张冰箱/食材照片试试？
      </p>
      <div
        v-for="(m, i) in messages"
        :key="i"
        class="chat-msg"
        :class="m.role"
      >
        <template v-if="m.role === 'user'">
          <img v-if="m.images.length" :src="m.images[0] ?? ''" alt="食材图片" class="chat-img" />
          <div class="chat-bubble">{{ m.text }}</div>
        </template>
        <template v-else>
          <div class="chat-card">
            <span class="chat-card-tag">私人厨师</span>
            <span v-if="!m.text && loading" class="chat-thinking">思考中…</span>
            <!-- eslint-disable-next-line vue/no-v-html -->
            <div v-else class="prose chat-md" v-html="renderMd(m.text)" />
          </div>
        </template>
      </div>
    </div>

    <!-- 错误提示 -->
    <Alert v-if="error" variant="destructive" style="margin: 10px 0">
      <AlertTitle>出错了</AlertTitle>
      <AlertDescription>{{ error }}</AlertDescription>
    </Alert>

    <!-- 输入区：一体化 composer 卡片 -->
    <div class="chat-input">
      <div class="composer">
        <div v-if="imageUrl" class="chip">
          <img :src="imageUrl" alt="待发送图片" />
          <Button variant="ghost" size="icon-xs" class="chip-x" aria-label="移除图片" @click="imageUrl = ''">
            ✕
          </Button>
        </div>
        <textarea
          v-model="input"
          class="composer-area"
          rows="2"
          placeholder="描述你的食材，或直接发图…"
          @keydown.enter.exact.prevent="send"
        />
        <div class="composer-bar">
          <label class="btn-attach" title="上传食材照片">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="m21 15-4.5-4.5a2 2 0 0 0-2.8 0L5 19" />
            </svg>
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden @change="onPickImage" />
          </label>
          <span class="composer-hint">Enter 发送 · Shift+Enter 换行</span>
          <Button v-if="loading" variant="secondary" size="sm" class="btn-stop" @click="stop">
            停止
          </Button>
          <Button v-else class="btn-send" :disabled="!input.trim() && !imageUrl" @click="send">
            发送
          </Button>
        </div>
      </div>
      <div class="chat-foot">
        <span class="chat-foot-note">内容由 AI 生成，仅供参考</span>
        <Button variant="ghost" size="sm" class="btn-text" :disabled="loading" @click="clearChat">
          清空会话
        </Button>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { navigateTo, useHead, useRoute, useUserSession } from '#imports'
import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'

/**
 * 私人厨师：与 lc-course 的 LangGraph agent 对话。
 * 链路：浏览器 → Nitro 网关（/api/tools/chef/*）→ 内网 Python FastAPI。
 * 图片先压缩，经预签名直传 OSS，再随消息发送公网 URL。
 */

interface ChatMsg {
  role: 'user' | 'assistant'
  text: string
  images: string[]
}

// 登录守卫：未登录跳登录页，登录后回到当前页
const { loggedIn } = useUserSession()
if (!loggedIn.value) {
  await navigateTo(`/login?redirect=${encodeURIComponent(useRoute().fullPath)}`, { replace: true })
}

// --- 1. 会话标识 ---
// threadId 即会话身份证，持久化到 localStorage，刷新/重进延续同一会话
const THREAD_KEY = 'chef-thread-id'
const threadId = ref('')

// --- 2. 消息与状态 ---
const messages = ref<ChatMsg[]>([])
const input = ref('')
const imageUrl = ref('') // 已上传待发送的图片 URL
const loading = ref(false)
const error = ref('')
const chatBox = ref<HTMLElement | null>(null)
let abortController: AbortController | null = null

// --- 3. Markdown 渲染 ---
// 助手回复是 markdown 报告，渲染后经 DOMPurify 消毒再上屏
let md: MarkdownIt | null = null
/** Markdown → HTML（markdown-it 惰性初始化）。 */
function renderMd(src: string): string {
  if (!md) md = new MarkdownIt({ breaks: true, linkify: true })
  return DOMPurify.sanitize(md.render(src))
}

// --- 4. 图片压缩与 OSS 直传 ---
// 前端压缩到 800KB 以内，避免大图拖慢上传与 agent 处理
function compressImage(file: File, maxDim = 1280, maxBytes = 800 * 1024): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      // 逐步降质量直到体积达标
      let q = 0.85
      const step = () => {
        canvas.toBlob((blob) => {
          if (blob && blob.size > maxBytes && q > 0.3) {
            q -= 0.15
            step()
          } else {
            resolve(blob && blob.size < file.size ? blob : file)
          }
        }, 'image/jpeg', q)
      }
      step()
    }
    img.onerror = reject
    img.src = url
  })
}

// 选图 → 压缩 → 预签名 → PUT 直传 OSS → 拿到公网访问地址
async function onPickImage(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!file) return
  error.value = ''
  try {
    const blob = await compressImage(file)
    const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : 'jpg'
    // 1. 网关层校验白名单并随机化对象 key
    const res = await $fetch<{ uploadUrl: string; contentType: string; accessUrl: string }>(
      '/api/tools/chef/presign',
      { params: { filename: `photo.${ext}` } }
    )
    // 2. 浏览器直传 OSS（不经过自己服务器）
    await $fetch(res.uploadUrl, {
      method: 'PUT',
      body: blob,
      headers: { 'Content-Type': res.contentType }
    })
    imageUrl.value = res.accessUrl
  } catch (err) {
    error.value = `图片上传失败：${err instanceof Error ? err.message : String(err)}`
  }
}

// --- 5. 发送与流式接收 ---
// 流式读取网关透传的纯文本 chunk，追加到末条助手消息
async function send() {
  const text = input.value.trim()
  const img = imageUrl.value
  if ((!text && !img) || loading.value) return
  // 有图无文时给默认问法
  const finalText = text || '请根据图片中的食材推荐菜谱'

  messages.value.push({ role: 'user', text: finalText, images: img ? [img] : [] })
  messages.value.push({ role: 'assistant', text: '', images: [] })
  input.value = ''
  imageUrl.value = ''
  error.value = ''
  loading.value = true
  scrollToBottom(true) // 用户自己的动作：强制跟到底

  abortController = new AbortController()
  try {
    const res = await fetch('/api/tools/chef/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: finalText, imageUrl: img, threadId: threadId.value }),
      signal: abortController.signal
    })
    if (!res.ok || !res.body) {
      throw new Error(`请求失败（${res.status}）：${await res.text()}`)
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      // 流式追加到末条助手消息（带守卫）
      const last = lastMsg()
      if (last) last.text += decoder.decode(value, { stream: true })
      scrollToBottom()
    }
    // 流意外结束且没有内容，视为生成中断
    const finalMsg = lastMsg()
    if (finalMsg && !finalMsg.text) {
      finalMsg.text = '（生成中断，请重试）'
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') {
      const last = lastMsg()
      if (last) last.text += '\n\n（已停止生成）'
    } else {
      error.value = e instanceof Error ? e.message : String(e)
      messages.value.pop() // 移除空的助手占位
    }
  } finally {
    loading.value = false
    abortController = null
    scrollToBottom()
  }
}

// 停止生成：中断流式请求
function stop() {
  abortController?.abort()
}

// --- 6. 会话管理 ---
// 拉取历史（LangGraph 检查点回放）
async function loadHistory() {
  const res = await $fetch<{ messages: ChatMsg[] }>('/api/tools/chef/messages', {
    params: { thread_id: threadId.value }
  }).catch(() => ({ messages: [] as ChatMsg[] }))
  messages.value = res.messages ?? []
}

// 进入页面：恢复 threadId 并回放历史
onMounted(async () => {
  let id = localStorage.getItem(THREAD_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(THREAD_KEY, id)
  }
  threadId.value = id
  await loadHistory()
  scrollToBottom(true) // 首次进入：直接定位到最新消息
})

// 清空会话：删除检查点并重开新会话
async function clearChat() {
  if (loading.value) return
  await $fetch('/api/tools/chef/messages', {
    method: 'DELETE',
    params: { thread_id: threadId.value }
  }).catch(() => {})
  messages.value = []
  error.value = ''
  const id = crypto.randomUUID()
  threadId.value = id
  localStorage.setItem(THREAD_KEY, id)
}

// --- 7. 滚动跟随：贴底才跟随 ---
// 用户上翻看历史时暂停自动滚动（pinned=false），滚回底部自动恢复跟随
const pinned = ref(true)
/** 滚动时判断是否仍「钉」在底部（用户上翻即解除自动跟随）。 */
function onChatScroll() {
  const el = chatBox.value
  if (!el) return
  // 距底 80px 以内视为"贴底"
  pinned.value = el.scrollHeight - el.scrollTop - el.clientHeight < 80
}
/** 平滑滚到消息区底部（钉住或 force 时执行）。 */
function scrollToBottom(force = false) {
  if (!force && !pinned.value) return
  nextTick(() => {
    chatBox.value?.scrollTo({ top: chatBox.value.scrollHeight })
  })
}

// 安全取末条消息（noUncheckedIndexedAccess 下数组索引可能为 undefined）
function lastMsg(): ChatMsg | undefined {
  return messages.value[messages.value.length - 1]
}

useHead({ title: '私人厨师' })
</script>

<style scoped>
/* 覆盖 .container 的 720px：聊天工具加宽到 960px；
   固定视口高度（header 实测 73px），对话区内部滚动、输入区常驻底部 */
.container.chef-page {
  max-width: 960px;
  height: calc(100vh - 73px);
  height: calc(100dvh - 73px);
  padding: 28px 24px 20px;
  display: flex;
  flex-direction: column;
}
.page-sub {
  margin-bottom: 18px;
}

/* 对话区：弹性撑满剩余高度，自身滚动 */
.chat-box {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 2px 12px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.chat-empty {
  color: var(--n-6);
  font-size: 13px;
  line-height: 1.54;
  text-align: center;
  margin: 48px 0;
}

/* 消息项：不收缩（修 flex 滚动容器把子项压扁、内容越界绘制导致的重叠） */
.chat-msg {
  flex-shrink: 0;
  min-width: 0;
}

/* 用户消息：右对齐气泡 + 缩略图 */
.chat-msg.user {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}
.chat-img {
  max-width: 180px;
  border-radius: var(--radius);
  border: 1px solid var(--border);
}
.chat-bubble {
  background: var(--n-2);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 10px 14px;
  font-size: 14px;
  line-height: 1.57;
  max-width: 85%;
  overflow-wrap: anywhere;
}

/* 助手回复：纸面卡片（此前无背景与页面混成一片） */
.chat-card {
  background: var(--n-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 12px 16px 14px;
}
.chat-card-tag {
  display: block;
  font-size: 12px;
  line-height: 1.4;
  color: var(--n-6);
  margin-bottom: 6px;
}
.chat-thinking {
  color: var(--n-6);
  font-size: 13px;
}
.chat-md {
  overflow-wrap: anywhere;
}
.chat-md :deep(h1) { font-size: 20px; }
.chat-md :deep(h2) { font-size: 18px; }
.chat-md :deep(h3) { font-size: 16px; }
.chat-md :deep(p) { margin: 0.6em 0; }
.chat-md :deep(ul), .chat-md :deep(ol) { padding-left: 1.4em; }
.chat-md :deep(table) {
  border-collapse: collapse;
  width: 100%;
  font-size: 13px;
  /* 宽表自身横向滚动，不把消息区撑破 */
  display: block;
  overflow-x: auto;
}
.chat-md :deep(th), .chat-md :deep(td) {
  border: 1px solid var(--border);
  padding: 6px 10px;
  text-align: left;
}
.chat-md :deep(img) { max-width: 100%; }

/* 输入区：一体化 composer 卡片 */
.chat-input {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.composer {
  background: var(--n-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  transition: border-color var(--dur) var(--ease), box-shadow var(--dur) var(--ease);
}
.composer:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.composer-area {
  width: 100%;
  border: none;
  background: none;
  resize: none;
  padding: 12px 14px 6px;
  min-height: 48px;
  max-height: 180px;
  font-size: 14px;
  line-height: 1.6;
  font-family: inherit;
  color: var(--n-10);
}
.composer-area:focus {
  outline: none;
}
.composer-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px 8px 10px;
}
.composer-hint {
  margin-right: auto;
  padding-left: 2px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-5);
}
.btn-attach {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-md);
  color: var(--n-6);
  cursor: pointer;
  user-select: none;
  transition: background var(--dur) var(--ease), color var(--dur) var(--ease);
}
.btn-attach:hover {
  background: var(--n-2);
  color: var(--n-9);
}
.btn-send,
.btn-stop {
  min-width: 64px;
}.chat-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2px;
}
.chat-foot-note {
  font-size: 12px;
  line-height: 1.5;
  color: var(--n-5);
}
/* 待发送图片预览（composer 卡片内） */
.chip {
  position: relative;
  width: fit-content;
  margin: 12px 14px 0;
}
.chip img {
  width: 72px;
  height: 72px;
  object-fit: cover;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  display: block;
}
/* 待发送图片预览的移除钮（覆盖 icon-xs 默认尺寸为 20px 圆形） */
.chip-x {
  position: absolute;
  top: -8px;
  right: -8px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: var(--n-1);
  color: var(--n-7);
  font-size: 11px;
}
.chip-x:hover {
  color: var(--n-9);
  background: var(--n-1);
}
/* 清空会话：弱化文字按钮 */
.btn-text {
  margin-left: auto;
  color: var(--n-6);
  font-size: 13px;
  height: 28px;
}
.btn-text:hover:not(:disabled) {
  color: var(--error);
  background: transparent;
}
</style>
