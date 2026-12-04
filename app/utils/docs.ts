/**
 * 收录文章（docs_imports）的前端类型与标签：/blog 列表、/blog/[...slug] 正文页共用。
 * 接口不改名（/api/docs/*），只是页面入口从 /docs 并进了 /blog。
 */

/** 列表项（/api/docs/list 返回形态，不含正文） */
export interface ImportedMeta {
  slug: string
  title: string
  sourceUrl: string
  translated: boolean
  /** SQLite datetime，形如 2026-11-18 23:25:14 */
  createdAt: string
}

/** 正文（/api/docs/by-slug 返回形态，服务端已渲染为安全 HTML） */
export interface ImportedFull extends Omit<ImportedMeta, 'slug'> {
  __imported: boolean
  html: string
}

/** 列表标签：收录 / 粘贴 / 上传，翻译过的加「· 译」 */
export function docKind(d: Pick<ImportedMeta, 'sourceUrl' | 'translated'>): string {
  let kind = '收录'
  if (d.sourceUrl.startsWith('paste:')) kind = '粘贴'
  else if (d.sourceUrl.startsWith('file:')) kind = '上传'
  if (d.translated) kind += ' · 译'
  return kind
}
