// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['nuxt-security', '@nuxt/content', 'shadcn-nuxt', 'nuxt-auth-utils'],
  // 关闭自动导入：所有依赖显式 import，打开文件就能看出用了什么。
  // 约定：Vue 核心 from 'vue'；框架/模块（Nuxt、h3、auth-utils 等）from '#imports'；项目自己的走真实路径。
  imports: {
    autoImport: false
  },
  runtimeConfig: {
    session: {
      // 登录状态保持 90 天
      maxAge: 60 * 60 * 24 * 90,
      // 登录 cookie 只走 HTTPS。纯 HTTP 过渡期（备案 / HTTPS 未就绪）用环境变量 NUXT_SESSION_COOKIE_SECURE=false 临时关闭。
      // 这里必须显式声明这个键：Nuxt 的环境变量只能覆盖已存在的配置项
      cookie: { secure: true }
    },
    // 管理密码：环境变量 NUXT_ADMIN_PASSWORD 注入；未配置时拒绝所有登录
    adminPassword: ''
  },
  shadcn: {
    prefix: '',
    componentDir: '@/components/ui'
  },
  css: ['~/assets/css/main.css', '~/assets/css/tailwind.css'],
  // 安全防护交给 Nuxt 官方安全模块 nuxt-security：登录限流、请求体上限、安全响应头。
  // 模块默认值比本站现状严，下面只关掉会改变现有行为的项，其余保持官方默认。
  security: {
    nonce: false, // 不用 CSP nonce（CSP 本站暂未开启）
    sri: false, // 没有第三方脚本，不需要子资源完整性哈希
    removeLoggers: false, // 保留 console，pm2 日志靠它排障
    corsHandler: false, // 全站同源调用，不开 CORS
    xssValidator: false, // 入口过滤会误伤含 HTML 的提示词正文；防 XSS 靠输出端 DOMPurify
    headers: {
      contentSecurityPolicy: false, // 待语音、OSS 直传、外链图片逐项验证后再开
      crossOriginEmbedderPolicy: false, // 会拦外链图片 / 字体
      xFrameOptions: false, // 会挡掉 Codex 内置浏览器预览；管理操作靠 SameSite=Lax 的 cookie
      strictTransportSecurity: false, // HTTPS 配好后再开
      referrerPolicy: 'strict-origin-when-cross-origin', // 官方默认 no-referrer，保留现有策略
      permissionsPolicy: { camera: ['self'], microphone: ['self'], geolocation: [], payment: [] } // 语音输入要麦克风
    },
    // 全局兜底：每 IP 每路由每分钟 1000 次，只拦洪水，正常使用碰不到
    rateLimiter: { tokensPerInterval: 1000, interval: 60_000 },
    // 普通请求体沿用官方默认 2MB；multipart 上传（WAV ≤25MiB、PDF ≤10MiB）放宽到 28MB
    requestSizeLimiter: { maxUploadFileRequestInBytes: 28e6 }
  },
  routeRules: {
    // 登录口：每 IP 10 分钟 5 次机会（模块首请求只建桶不扣，所以填 4）
    '/api/auth/login': { security: { rateLimiter: { tokensPerInterval: 4, interval: 600_000 } } },
    // 登录页和接口 JSON 不进搜索引擎（robots.txt 只是劝退，这个头才是硬约束）
    '/login': { headers: { 'X-Robots-Tag': 'noindex' } },
    '/api/**': { headers: { 'X-Robots-Tag': 'noindex' } }
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      // esbuild 压缩只缩空白不做前缀替换；避免 lightningcss 把 backdrop-filter 降级为仅 -webkit- 版本
      cssMinify: 'esbuild'
    }
  },
  // shadcn-vue registry 生成的组件以 `import { cn } from 'cn'` 引入工具函数，映射到项目内实现。
  // 必须写绝对路径：'~/lib/utils' 会被原样写进生成的 tsconfig（非相对路径），TS 5.9 报 TS5090，前端类型检查会被跳过
  alias: {
    cn: fileURLToPath(new URL('./app/lib/utils', import.meta.url))
  },
  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      title: 'Real',
      link: [
        // 站点图标：牛头像（public/favicon.png / apple-touch-icon.png / favicon.ico 兜底）
        { rel: 'icon', type: 'image/png', href: '/favicon.png' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        // 思源宋体：分片按需加载，国内用 loli 镜像（部署自有域名时可换自托管）
        {
          rel: 'stylesheet',
          href: 'https://fonts.loli.net/css2?family=Noto+Serif+SC:wght@400;600;900&display=swap'
        }
      ]
    }
  },
  content: {
    build: {
      markdown: {
        highlight: {
          theme: { default: 'github-light', dark: 'github-dark' },
          langs: ['ts', 'js', 'vue', 'json', 'bash', 'md', 'python', 'java']
        }
      }
    }
  }
})
