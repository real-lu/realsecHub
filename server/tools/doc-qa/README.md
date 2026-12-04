# doc-qa：agent 工具预留位

目标：对 content/blog/ 原创文章与 docs_imports 收录库做检索增强问答——模型先检索、再组织答案，
需要多步执行，属于"范式三"。

## 什么时候动手

满足以下任一条，再引入框架（LangGraph / Pydantic AI，装进 server/lib/engine/）：

- 需要"先检索再回答"的两步以上流程
- 需要模型自主决定调用哪个工具
- 单次调用 + 拼 prompt 已经写不舒服了

在那之前，不要提前引入依赖。

## 建议形态

```
server/tools/doc-qa/
├── index.ts        # 消息构造 + 流程编排（LangGraph 图放这里）
├── retriever.ts    # 笔记检索（向量库或全文检索）
└── prompt.md       # system prompt 独立维护
```

接口层照旧：server/api/tools/doc-qa.post.ts 薄转发，
前端流式读取参考 `app/pages/tools/ai/chef.vue` 的 getReader 写法。
