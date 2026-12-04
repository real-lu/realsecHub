# realsecHub

个人站点：博客（含好文章收录）、工具集成。Nuxt 4 全栈，一个项目装下所有。

## 开发

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

模型走 OpenAI 兼容接口：复制 `.env.example` 为 `.env`，配 `LLM_BASE_URL` / `LLM_MODEL` / `LLM_API_KEY` 三个变量（默认本地 Ollama，可切 DeepSeek 等云端；语音 ASR 自动回落同一 key）。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 框架 | Nuxt 4 + Vue 3 + TypeScript（全栈单项目，Nitro 服务端） |
| 内容 | @nuxt/content 3（博客 Markdown）；收录文章存 `.data/docs-import.db`，即时生效不用重建 |
| UI | Tailwind CSS 4、shadcn-vue（reka-ui）、lucide 图标、vue-sonner 通知、vuedraggable 拖拽 |
| 数据 | better-sqlite3（`.data/*.db`：导航收藏 / 知识卡片 / 每日计划 / 厨师） |
| AI | 统一出口 `server/lib/llm.ts`（OpenAI 兼容协议，换模型只改环境变量）；LangChain / LangGraph 为 agent 引擎预留 |
| 其他 | @vueuse/core、zod 校验、undici 网页抓取（支持代理）、ali-oss 图床、dompurify + markdown-it |

## 项目结构

```text
realsecHub/
├── app/                        # 前端
│   ├── assets/css/             # main.css 设计 token（全站唯一颜色来源）+ tailwind.css 入口
│   ├── components/
│   │   ├── ui/                 # shadcn-vue 组件（自动导入，缺组件用 CLI 补装）
│   │   ├── home/               # 门户首页：工具橱窗 + 6 个滚动激活演示
│   │   └── tools/              # 工具页组件（prompts / daily-plan / links）
│   ├── composables/            # 状态管理：usePrompts / useDailyPlan / useVoiceInput 等
│   ├── lib/                    # 前端工具函数（cn 等）
│   ├── pages/                  # 路由：index 门户首页 / tools/ 一路由一工具 / blog（含收录）
│   ├── utils/                  # TOOLS 元数据（header 下拉 / 页脚 / 工具目录页共用）
│   └── app.vue                 # 根壳：header / footer / 背景层 / TooltipProvider / Toaster
├── server/                     # 后端（Nitro）
│   ├── api/                    # HTTP 接口层（薄：只做校验和转发）；tools/ 一工具一组，另有 daily/ voice/
│   ├── lib/llm.ts              # ★ 全站唯一模型出口，换模型只改环境变量
│   ├── lib/engine/             # agent 引擎预留位（需要多步编排时再引入框架）
│   └── tools/<名>/             # 工具实现层（prompt、数据层），一工具一目录
├── shared/                     # 前后端共享代码（导航分类配置 link-categories）
├── content/                    # Markdown 内容（blog/）
├── public/                     # 静态资源（头像 / favicon / robots）
├── scripts/                    # 脚本：import-links.mjs 收藏种子导入（幂等）等
└── .data/                      # 运行时 SQLite（links / prompts / daily-plan / chef）+ kv + 内容缓存
```

## 加新工具

三种范式，照抄即可：

1. 纯前端：直接在 `app/pages/tools/` 写页面，不需要后端（暂无内置示例）
2. 单次 AI 调用：接口里调 `server/lib/llm.ts`，可复用的逻辑放 `server/tools/<名>/`（例：`links/analyze.post.ts`、`daily-plan`）
3. agent：见 `server/tools/doc-qa/README.md`

## 切换模型

复制 `.env.example` 为 `.env`，改三个变量。

## 项目完成标准

| 标准 | 现状 |
| --- | --- |
| 明确场景与目标用户 | ✅ 个人门户：自用工具箱 + 博客 / 文档发布；来访者可试用全部工具 |
| 工具列表 / 权限分级 / 错误处理 | ✅ 工具 4 个；权限分级：接口门卫默认需登录，公开清单只放只读接口，AI 密钥只存服务端；错误处理：统一链路（服务端 statusMessage → toast / Alert） |
| 有 trace，失败后能复盘 | 🚧 未做：规划 Nitro 请求日志 + LLM 调用记录（traceId 落 `.data`，失败可回放） |
| 20 条以上 eval case | 🚧 未做：规划 AI 工具评测集（chef / prompts 整理 / links 补全 各建输入 → 期望断言） |
| README 让别人 clone 后跑通最小 demo | ✅ `pnpm install && pnpm dev` 即起，博客 / 文档零配置可看；AI 工具填 `.env` 变量后可用 |
| 简历讲清架构 / 指标 / trade-off | 🚧 架构与 trade-off 已可讲（本 README + 首页工具橱窗）；量化指标待补（如 LLM 首字延迟、抓取成功率） |

## 部署（国内服务器，备案后）

```bash
pnpm build      # 产出 .output/
node .output/server/index.mjs   # 需 Node 20+，用 pm2 守护
```

服务器 `.env` 必须带 `NUXT_APP_SECRET`（`openssl rand -base64 32`）和 `NITRO_HOST=127.0.0.1`（只让 Caddy 连 Node）。
Caddy 是公网唯一入口，备案通过后按下面配置（HTTPS 自动签证书；`request_body` 兜住 chunked 大请求；`encode` 让 2.8MB 的首屏资源在 3M 带宽下可接受）：

```
realsec.top, www.realsec.top {
	encode zstd gzip
	request_body {
		max_size 32MB
	}
	reverse_proxy 127.0.0.1:3000
}
```

不要配置 `trusted_proxies` 为公网段：默认行为下 Caddy 会用直连 IP 覆盖来访的 `X-Forwarded-For`，登录限流按这个 IP 计数才有效。
