# realsecHub 项目约定

## 样式体系（2026-11 切换后）

三层架构，颜色永远只有一个来源：`app/assets/css/main.css` 的 Yohaku token。

| 层 | 取件处 | 规则 |
|---|---|---|
| 颜色/圆角/动效 token | `main.css`（唯一来源） | 任何组件禁止硬编码色值；shadcn 语义色已映射到 token（见 `tailwind.css` 的映射块） |
| 功能 UI | shadcn-vue（`app/components/ui/`，shadcn-nuxt 自动导入） | 新代码一律用 `<Button> <Input> <Card> <Tabs> <Select> <AlertDialog> ...`；缺组件用 `pnpm dlx shadcn-vue@latest add <name> -y < /dev/null`（注意配 `npm_config_registry=https://registry.npmjs.org`，本地镜像滞后） |
| 动效点缀 | Vue Bits（**暂缓接入**） | 接入时用 Tailwind 变体 + 零依赖筛选（禁 gsap/three/ogl/motion），颜色 prop 传 Yohaku 变量值 |

硬性约束：

- Tailwind 只引了 theme + utilities 两层（`tailwind.css`），**没有 preflight**——不要补 `@import "tailwindcss"`，否则全局 reset 会扰动存量页面
- 深色模式无 `.dark` class：所有色经 `--n-*` / shadcn 语义变量中转，`prefers-color-scheme` 自动翻转；给组件写样式时同样只用变量
- 旧全局类 `.btn/.input/.textarea/.badge/.card` 已标 LEGACY 共存，存量页面继续可用；新代码禁止再用，旧页面迁移后逐步删除
- 投影仍只有 `--shadow-whisper`；shadcn Card 默认 `shadow-xs`，使用时加 `class="shadow-none"`（现有用法已统一）
- shadcn Card 默认 `flex flex-col`（竖排）：需要横排时必须显式加 `flex-row`——tailwind-merge 只覆盖同组类，方向默认值不会自动消失；scoped 样式里的 `display:flex` 覆盖不了 `flex-direction`

## 常用命令

- 构建：`npm run build`；启动：`env -u OSS_ACCESS_KEY_ID -u OSS_ACCESS_KEY_SECRET node --env-file=.env .output/server/index.mjs`（3000 端口）
- 本地常驻（pm2，3001 端口，脱离聊天终端）：首次 `pm2 start ecosystem.config.cjs`；改完代码 `npm run build && pm2 restart hub-local`；状态 `pm2 list`；日志 `pm2 logs hub-local`（落在 `.data/pm2/`）。**本地不要再手动 node 启动**，会随会话被回收
- 部署：`scripts/deploy.sh` 同步代码到云服务器并安装、构建、pm2 重载；加 `--with-data` 连本地 sqlite 快照一起同步。服务器地址不进 git：写在 `.env` 的 `DEPLOY_HOST` / `DEPLOY_USER`（目录 `/var/www/personal-hub`，密钥 `.data/ssh/ecs_ed25519`）
- 装包：pnpm 加 `--registry=https://registry.npmjs.org`
- 导航收藏种子导入（幂等）：`node scripts/import-links.mjs`（`.data/links.db`）
- 数据清理红线：只允许按精准 id/条件删自己造的数据，**任何全表 DELETE 必须先问用户**

## 代码风格约定

- Vue SFC 块顺序统一 `<template>` → `<script setup lang="ts">` → `<style scoped>`——先看结构再看逻辑，存量组件全部如此，新建组件必须遵守
- 函数一律带一行中文 JSDoc；API 端点文件头部一行用途注释（既有惯例固化）
- 前端 composable 类型手写同构，不从 `server/` 跨端导入（避免把 sqlite 打进前端包）

## 工具清单

- 每个工具 = `server/tools/<名>/`（数据层）+ `server/api/tools/<名>/`（薄接口）+ `app/pages/tools/...`（页面），模型调用只走 `server/lib/llm.ts`
- 现有：daily-plan、chef、links（导航收藏，`.data/links.db`，AI 补全走 `links/analyze.post.ts`）、prompts（知识卡片，`kind` 分提示词/方法/灵感）
- docs-import（文章收录，`.data/docs-import.db`，接口 `/api/docs/*`；页面入口在 /blog 登录后，访客只读；旧 `/docs/**` 302 到 `/blog/**`）

## 安全约定（2026-12 审计后固化）

原则：通用安全能力一律用现成官方库，不手写。登录态用 `nuxt-auth-utils`，限流 / 请求体上限 / 安全响应头用 `nuxt-security`（Nuxt 官方安全模块），项目自己只写「哪些接口公开」这一条业务规则。

- `/api/**` 默认必须登录（`server/middleware/auth.ts`）；新接口不进 `server/utils/auth.ts` 的 `PUBLIC_API` 白名单就自动受保护，只有逐个读过实现确认只读无敏感字段才能放行
- 登录：`POST /api/auth/login` 只做密码常量时间比较；限流配在 `nuxt.config.ts` routeRules 的 `/api/auth/login`（每 IP 10 分钟 5 次），由 nuxt-security 执行。客户端 IP 由模块按 `X-Forwarded-For` 取值——前提是 Caddy 不配 `trusted_proxies` 为公网段（默认会用直连 IP 覆盖来访 XFF）；项目代码里不要再自己解析 IP
- `nuxt-security` 的默认值比本站现状严，`nuxt.config.ts` 的 `security` 块逐项关掉了会改变现有行为的项（CSP / nonce / SRI / 入口 XSS 过滤 / 去除 console / CORS / X-Frame-Options / HSTS / COEP）；开回任何一项前先逐功能验证（语音输入、OSS 直传、外链图片、Codex 内置预览）
- `nuxt-security` 在 `package.json` 里锁死精确版本（当前 2.5.0）：2.6 起要求 Node ≥ 24，服务器和本地都是 Node 22，**不要升**；升级前先升 Node 并重新验证
- 任何服务端代抓外部网址：请求前 `assertPublicUrl(url)`，直连 fetch 必须挂 `dispatcher: safeDirectAgent`（都在 `server/utils/safe-url.ts`），防 SSRF 探内网 / 云元数据
- 代抓回来的响应体只能用 `readBytesCapped` / `readTextCapped`（同文件）封顶读取，**禁止 `res.text()` / `res.arrayBuffer()`**——大小上限要在下载中断，不是下载完再检查
- 请求体上限由模块负责：普通请求 2MB，multipart 28MB；没有 `Content-Length` 的 chunked 请求模块不拦，由 Caddy `request_body max_size` 兜底
- Node 只监听 `127.0.0.1`（`NITRO_HOST`，本地 pm2 配置里已带，服务器 `.env` 也要带），公网唯一入口是 Caddy
- `.env.example` 只放占位值，真实密钥只进 `.env`
- `/login` 与 `/api/**` 带 `X-Robots-Tag: noindex`（routeRules）；登录态接口响应统一 `Cache-Control: private, no-store`（门卫中间件）
