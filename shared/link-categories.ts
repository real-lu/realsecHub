/**
 * 导航收藏 —— 分类→标签映射配置（共享：app 与 server 双端引用 #shared/link-categories）。
 * 分组只管展示与 AI 候选池，不参与存储；
 * 匹配大小写不敏感，未落入任何分组的标签在侧栏动态归入「其他」。
 * 新增领域时：在此加组 + 预埋常用标签（同时成为 AI 打标候选池）。
 */

export interface LinkCategory {
  name: string
  tags: string[]
}

export const linkCategories: LinkCategory[] = [
  {
    name: '前端技术',
    tags: ['JavaScript', 'TypeScript', 'ES6', 'CSS', 'HTML', 'Vue', 'React', 'Node.js', 'Tailwind', 'Flexbox', 'Proxy', 'EventLoop', '前端', '静态网站']
  },
  {
    name: '动效特效',
    tags: ['动画', '特效', 'Hover', '打字效果', '渐变', '滚动', '微交互', 'Loader', '3D']
  },
  {
    name: 'UI 与素材',
    tags: ['UI', '组件', '设计工具', '界面', '落地页', '插画', '人物', '背景', '素材', '图片', '视频', 'SVG', '占位图', '字体', '谷歌字体', '图标', '免费', '商用', '毛玻璃']
  },
  {
    name: 'AI 与 Agent',
    tags: ['AI', 'AI生成', 'Agent', 'LLM', '大模型', '提示词', 'RAG', 'MCP', 'AI编码', '机器学习', '深度学习', '多模态', '向量数据库']
  },
  {
    name: '后端服务',
    tags: ['后端', 'API', '数据库', 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', '消息队列', 'Kafka', '微服务', '网关', 'ORM', 'GraphQL', 'WebSocket', '分布式', '缓存']
  },
  {
    name: '测试质量',
    tags: ['测试', '单元测试', 'E2E', '自动化测试', '压测', 'Mock', '质量']
  },
  {
    name: '运维部署',
    tags: ['运维', '部署', 'Docker', 'Kubernetes', 'CI/CD', '监控', '日志', '云服务', '服务器', 'Linux', 'Nginx', '安全', '网络']
  },
  {
    name: '开发工具',
    tags: ['工具', '开发工具', '在线编辑器', '脚手架', '生成器', 'Git', '图片压缩', '优化', '格式转换', 'GIF', 'Border', 'Clip-path', '分割线', 'SEO', '网站分析', '选择器', '效率', '下载', '文件处理']
  },
  {
    name: '学习资源',
    tags: ['教程', '学习', '视频教程', '在线教程', '文档', '可视化', '心智模型', '前置知识', '怪癖', '游戏', '代码片段', '博客', '书籍']
  },
  {
    name: '社区平台',
    tags: ['社区', '问答', '技术', '中文', '编程', '资源', '大全']
  }
]

/** AI 候选标签全集（组内标签并集）。 */
export function allCategoryTags(): string[] {
  return [...new Set(linkCategories.flatMap((c) => c.tags))]
}

/** 标签 → 分组（大小写不敏感）。 */
export function categoryOf(tag: string): LinkCategory | undefined {
  const lower = tag.toLowerCase()
  return linkCategories.find((c) => c.tags.some((t) => t.toLowerCase() === lower))
}

/**
 * 标签集合按分组排布：
 * 1. overrides[tag] 自定义归属优先（组名可以是配置外的新组，动态追加到侧栏末尾）
 * 2. 否则走静态配置（大小写不敏感）
 * 3. 都没有归「其他」
 * customGroups：显式创建的自定义组（含空组），始终出现在结果里排在配置组之后。
 * hiddenGroups：被隐藏的组（内置或自定义），从结果剔除；命中这些组的标签统一落入「其他」。
 * groupOrder：用户自定义的分组顺序主链（完整可见组序列）；未收录的组按默认序补尾。「其他」恒末。
 * tags 传入前请先做大小写合并（display 形式），overrides 的 key 与之精确匹配。
 */
export function groupTags(
  tags: string[],
  overrides: Record<string, string> = {},
  customGroups: string[] = [],
  hiddenGroups: string[] = [],
  groupOrder: string[] = []
): Array<{ name: string; tags: string[] }> {
  const hidden = new Set(hiddenGroups)
  // 默认序：配置组（剔除隐藏）→ 显式自定义组
  const defaultOrder: string[] = linkCategories.map((c) => c.name).filter((gn) => !hidden.has(gn))
  for (const gn of customGroups) {
    if (gn && !defaultOrder.includes(gn) && !hidden.has(gn)) defaultOrder.push(gn)
  }
  // 用户排序主链（过滤已不存在的组），缺的组按默认序补尾
  let order: string[]
  if (groupOrder.length) {
    order = groupOrder.filter((gn) => defaultOrder.includes(gn))
    for (const gn of defaultOrder) {
      if (!order.includes(gn)) order.push(gn)
    }
  } else {
    order = [...defaultOrder]
  }
  for (const gn of Object.values(overrides)) {
    if (gn && !order.includes(gn) && !hidden.has(gn)) order.push(gn)
  }

  const buckets = new Map<string, string[]>()
  for (const t of tags) {
    const custom = overrides[t]
    let gn = custom || categoryOf(t)?.name || '其他'
    if (hidden.has(gn)) gn = '其他'
    if (!order.includes(gn)) order.push(gn)
    if (!buckets.has(gn)) buckets.set(gn, [])
    buckets.get(gn)!.push(t)
  }

  // 「其他」排最后；显式自定义组即便空也保留（侧栏可见 0 计数）
  const sorted = order.filter((gn) => buckets.has(gn) || customGroups.includes(gn))
  sorted.sort((a, b) => (a === '其他' ? 1 : b === '其他' ? -1 : 0))
  return sorted.map((name) => ({ name, tags: buckets.get(name) ?? [] }))
}
