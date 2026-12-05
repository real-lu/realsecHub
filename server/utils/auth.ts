import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * 登录配套工具：公开接口清单 + 密码常量时间比较。
 * /api/** 默认必须登录；只有 PUBLIC_API 里逐条确认过的才对访客放行。
 * 新增接口不写进这里，自动受保护。
 * 登录限流、请求体上限、安全响应头由 nuxt-security 模块负责（配置见 nuxt.config.ts）。
 */

/** 无需登录的接口（方法 + 路径精确匹配；逐个读过实现后确认）。 */
const PUBLIC_API: { method: string; pattern: RegExp }[] = [
  { method: 'GET', pattern: /^\/api\/daily\/quote$/ }, // 首页一言
  { method: 'GET', pattern: /^\/api\/github\/stats$/ }, // 首页 GitHub 公开 Star 汇总
  { method: 'GET', pattern: /^\/api\/github\/contributions$/ }, // 首页 GitHub 贡献热力图
  { method: 'GET', pattern: /^\/api\/docs\/list$/ }, // 收录文章列表
  { method: 'GET', pattern: /^\/api\/docs\/by-slug$/ }, // 收录文章正文
  { method: 'GET', pattern: /^\/api\/docs\/assets\/[^/]+\/[^/]+$/ }, // 收录文章图片
  { method: 'GET', pattern: /^\/api\/tools\/prompts$/ }, // 知识卡片列表
  { method: 'GET', pattern: /^\/api\/tools\/prompts\/groups$/ }, // 提示词集
  { method: 'GET', pattern: /^\/api\/tools\/links$/ }, // 导航收藏列表
  { method: 'GET', pattern: /^\/api\/tools\/links\/tag-groups$/ }, // 收藏标签分组
  // 登录库自带的会话端点（GET 读自己的会话 / DELETE 清自己的会话，模块只注册了这两个方法）
  { method: 'GET', pattern: /^\/api\/_auth\/session$/ },
  { method: 'DELETE', pattern: /^\/api\/_auth\/session$/ },
  { method: 'POST', pattern: /^\/api\/auth\/login$/ },
  { method: 'POST', pattern: /^\/api\/auth\/logout$/ }
]

/** 判断一次请求是否命中公开清单。 */
export function isPublicApi(method: string, pathname: string): boolean {
  return PUBLIC_API.some((p) => (p.method === '*' || p.method === method) && p.pattern.test(pathname))
}

/** 常量时间比较：先各自 sha256 再比，长度不同也不泄露时序。 */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}
