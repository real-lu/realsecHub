<template>
  <main class="login-page rise">
    <form class="login-card" @submit.prevent="submit">
      <span class="eyebrow">Private</span>
      <h1 class="page-title">登录</h1>
      <p class="page-sub">这里的内容只给自己看。</p>
      <Input
        v-model="password"
        type="password"
        placeholder="管理密码"
        autocomplete="current-password"
        autofocus
      />
      <Button type="submit" class="w-full" :disabled="!password || loading">
        {{ loading ? '验证中…' : '进入' }}
      </Button>
      <p v-if="error" class="login-err" role="alert">{{ error }}</p>
    </form>
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { navigateTo, useHead, useRoute, useUserSession } from '#imports'
useHead({ title: '登录' })

const route = useRoute()
const { loggedIn, fetch: fetchSession } = useUserSession()
const password = ref('')
const loading = ref(false)
const error = ref('')

// 已登录的直接回首页，不用再输一遍
if (loggedIn.value) {
  await navigateTo('/', { replace: true })
}

/** 提交密码；成功后回到来路页（只接受站内路径，防止被带到外站）。 */
async function submit() {
  if (!password.value || loading.value) return
  loading.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: { password: password.value } })
    // 登录接口只写了 cookie，内存里的会话状态不会自己变，必须拉一次，否则跳转后 loggedIn 还是 false
    await fetchSession()
    const redirect = route.query.redirect
    const target =
      typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/'
    await navigateTo(target, { replace: true })
  } catch (e) {
    const m = e as { statusCode?: number; data?: { statusMessage?: string } }
    // 限流由 nuxt-security 返回 429，模块自带的是英文文案，这里换成中文
    error.value =
      m?.statusCode === 429 ? '尝试次数太多，10 分钟后再试' : (m?.data?.statusMessage ?? '没登进去，再试一次')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  min-height: 70vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.login-card {
  width: 100%;
  max-width: 360px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 32px 28px;
  background: var(--n-1);
  border: 2px solid var(--ink);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lift);
}
.login-card .page-sub {
  margin: 0 0 4px;
}
.login-err {
  margin: 0;
  font-size: 13px;
  color: var(--error);
}
</style>
