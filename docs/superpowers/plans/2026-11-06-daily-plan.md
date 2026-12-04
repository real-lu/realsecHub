# 每日计划工具 实现计划

**Goal:** 粘贴零散待办 → llmChat 解析成结构化任务 → 每日打卡 / 复盘 / 周月目标拆解，SQLite 持久化。

**Architecture:** 三层——`server/tools/daily-plan/`（db + AI 解析）→ `server/api/tools/daily-plan/*.ts`（薄接口）→ `useDailyPlan.ts` composable + 4 个纯渲染组件。AI 解析失败降级按行拆分。

**Tech Stack:** Nuxt 4 文件路由 / better-sqlite3（.data/daily-plan.db）/ zod v3 / llmChat() / 原生拖拽 / 纯 CSS 柱状图（零新依赖）。

## 已确认决策
- 页面路由 `/tools/ai/daily-plan`（随 AI 工具组）
- 补 5 个端点：tasks/reorder、tasks/postpone、subtasks 增改删
- 连续打卡 = 当日完成 ≥1 任务；今天未完成不打断，从昨天倒推

## 表结构
- daily_tasks(id, date, name, time_slot, priority, category, done, postponed, sort_order, created_at) + INDEX(date)
- daily_reviews(date PK, q_best, q_unfinished, q_improve, updated_at)
- goals(id, type week|month, title, deadline, created_at)
- goal_subtasks(id, goal_id FK CASCADE, name, done)

## 任务清单
- [ ] Task 1 db.ts：建表 + CRUD + stats（weekRate/streak/last7）
- [ ] Task 2 parse.ts：llmChat + zod 校验 + 按行降级（服务端永不 5xx）
- [ ] Task 3 任务接口：parse.post / tasks.get / tasks.post / tasks/[id].patch / tasks/[id].delete / tasks/reorder.post / tasks/postpone.post
- [ ] Task 4 复盘统计：review.get / review.put / stats.get
- [ ] Task 5 目标：goals.get / goals.post / goals/[id].patch / goals/[id].delete / subtasks.post / subtasks/[id].patch / subtasks/[id].delete
- [ ] Task 6 useDailyPlan.ts（模块级共享状态 + api 助手 + injectDraft 跨页签注入）
- [ ] Task 7 页面薄壳（container-wide + 4 标签页，accent 下划线激活态）
- [ ] Task 8 TodayPlan（进度条 / 勾选划线动画 / 行内编辑 / 原生拖拽 / 空状态 / 降级提示）
- [ ] Task 9 TrackHistory（日期回看 / 3 统计卡 / 纯 CSS 柱状图）
- [ ] Task 10 DailyReview（3 问 + 未完成一键顺延）
- [ ] Task 11 GoalBoard（目标卡 grid / 子任务进度 / 加入今日 / 两步删除确认）
- [ ] Task 12 tools/index.vue 注册 + 构建 + curl/浏览器全链路验证 + 4 次提交

## 样式红线
颜色仅变量；圆角仅 --radius/-md；动效仅 --dur/--ease；投影仅 --shadow-whisper；中文最高 medium；accent ≤5%；正文 --n-9 / 次要 --n-7 / 弱化 --n-6。
