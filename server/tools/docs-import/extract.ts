/**
 * 网址收录 —— 抓取与转换层。
 * 链路：undici 抓取 → linkedom 建 DOM → @mozilla/readability 提正文 → turndown 转 Markdown
 *      → 中文占比检测 →（可选）llmChat 分段翻译 → 拼出处块。
 * 任一步失败都抛带语义的 Error，由端点层转成 statusMessage。
 */

import undiciPkg from 'undici'
const { fetch: undiciFetch, ProxyAgent } = undiciPkg
import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'
import TurndownService from 'turndown'
import { extractImages, extractTextItems, getDocumentProxy, renderPageAsImage } from 'unpdf'
import { createHash } from 'node:crypto'
import { llmChat } from '../../lib/llm'
import { readBytesCapped, readTextCapped, safeDirectAgent } from '../../utils/safe-url'

const FETCH_TIMEOUT = 15_000
const PDF_FETCH_TIMEOUT = 30_000
const MAX_HTML = 200_000
const MAX_PDF = 10 * 1024 * 1024
const MAX_TEXT = 120_000
const CHUNK_MAX = 3500

// 页面抓取代理（FETCH_PROXY 配置时生效），与 links/analyze 同款模式。
const fetchDispatcher = process.env.FETCH_PROXY ? new ProxyAgent(process.env.FETCH_PROXY) : undefined

export interface ImportResult {
  slug: string
  title: string
  content: string
  translated: boolean
  notice: string
  images: PdfImage[]
}

/** PDF 提取出的图片（PNG 字节，待入库）。 */
export interface PdfImage {
  name: string
  page: number
  y: number
  data: Uint8Array
}

/** Markdown 块（带页面坐标，用于与图片交织排序）。 */
interface MdBlock {
  text: string
  page: number
  y: number
}

/** 进度事件：端点层编码为 NDJSON 行推给前端。 */
export interface ImportStep {
  phase: 'fetch' | 'extract' | 'detect' | 'translate' | 'translate-done' | 'done' | 'error'
  text: string
  progress?: string
  level?: 'error'
  result?: { slug: string; title: string; notice: string; seconds: number }
}

/** 字节数人性化展示。 */
const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.round(n / 1024)}KB`)

const TRANSLATE_SYSTEM =
  '你是专业的文章翻译。把用户给出的 Markdown 片段逐段翻译成简体中文：' +
  '只翻译正文文字，保留原意与语气；Markdown 语法、链接 URL、图片 URL、行内代码保持原样；' +
  '形如 @@CODE0@@ 的占位符必须原样保留，一个都不能动；专有名词可保留英文。' +
  '只输出翻译后的 Markdown，不要任何解释或前后缀。'

/** GitHub blob 页转 raw 原文件（拿 Markdown 原文比抓网页干净）。 */
export function normalizeUrl(url: string): string {
  const m = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i)
  return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}` : url
}

/** raw 链接反解成 github.com blob 页（文内相对链接指向人类友好的网页视图，而不是裸文本）。 */
export function githubRawToBlob(url: string): string {
  const m = url.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(.+)$/i)
  return m ? `https://github.com/${m[1]}/${m[2]}/blob/${m[3]}` : url
}

/** 从 URL 文件名提取标题兜底（PDF/纯文本用）。 */
function titleFromUrl(url: string): string {
  const name = decodeURIComponent(url.split('/').pop() || '').replace(/\.[a-z]+(\?.*)?(#.*)?$/i, '')
  return (name.replace(/[-_]+/g, ' ').trim() || '文档').slice(0, 80)
}

/** 把 Markdown 里的相对链接/图片解析为源站绝对地址（锚点、mailto、data 与已是绝对的保持原样；代码块内的示例链接不动）。 */
function absolutizeLinks(md: string, baseUrl: string): string {
  const codes: string[] = []
  const masked = md.replace(/```[\s\S]*?```/g, (m) => {
    codes.push(m)
    return `\n@@ABS${codes.length - 1}@@\n`
  })
  const body = masked.replace(/(\[[^\]]*\]\()([^)\s]+)(\))/g, (full, head, href, tail) => {
    if (/^(#|https?:|mailto:|data:|javascript:)/i.test(href)) return full
    try {
      return `${head}${new URL(href, baseUrl).href}${tail}`
    } catch {
      return full
    }
  })
  return body.replace(/@@ABS(\d+)@@/g, (_, i) => codes[Number(i)])
}

/** 抓取：优先走 FETCH_PROXY 代理；代理缺失/失败/异常响应时降级直连重试（两层都败才抛）。 */
async function fetchWithFallback(url: string, timeout: number): Promise<Awaited<ReturnType<typeof undiciFetch>>> {
  const opts = {
    headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' },
    signal: AbortSignal.timeout(timeout),
    redirect: 'follow' as const
  }
  if (fetchDispatcher) {
    try {
      const viaProxy = await undiciFetch(url, { ...opts, dispatcher: fetchDispatcher })
      if (viaProxy.ok) return viaProxy
      console.warn(`[docs-import] 代理响应异常 HTTP ${viaProxy.status}，降级直连 ${url}`)
    } catch (e) {
      console.warn(`[docs-import] 代理抓取失败（${e instanceof Error ? e.message : e}），降级直连 ${url}`)
    }
  }
  // 直连分支重建 signal：代理轮超时后旧 signal 已触发，复用会让降级立即失败
  // 直连走 safeDirectAgent：建连前再查一次解析结果，302 跳到内网也会被拦
  const direct = await undiciFetch(url, { ...opts, signal: AbortSignal.timeout(timeout), dispatcher: safeDirectAgent })
  if (!direct.ok) throw new Error(`HTTP ${direct.status}`)
  return direct
}

/** 抓取网址并转成可收录的 Markdown：网页 readability / PDF 结构化 / 纯文本直收；英文按需翻译。onStep 逐步上报。 */
export async function importFromUrl(
  url: string,
  wantTranslate: boolean,
  onStep?: (s: ImportStep) => void
): Promise<ImportResult> {
  const t0 = Date.now()
  const raw = normalizeUrl(url)
  const isPdfUrl = /\.pdf(\?|#|$)/i.test(raw)
  onStep?.({ phase: 'fetch', text: isPdfUrl ? '正在抓取 PDF…' : '正在抓取网页…' })
  let res: Awaited<ReturnType<typeof undiciFetch>>
  try {
    res = await fetchWithFallback(raw, isPdfUrl ? PDF_FETCH_TIMEOUT : FETCH_TIMEOUT)
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e)
    console.error(`[docs-import] fetch 失败（代理与直连均试过）${raw}: ${reason}`)
    throw new Error(`页面抓取失败（${reason}），请确认网址可公开访问`)
  }

  // --- 分流：PDF / 纯文本 Markdown / 网页（链接基准用原始页面地址，相对链接解析成正常网页链接） ---
  const linkBase = githubRawToBlob(url)
  const ct = res.headers.get('content-type') || ''
  let md = ''
  let title: string
  let preNotice = ''
  let detail = ''
  let pdfImages: PdfImage[] = []
  let slug = ''
  if (ct.includes('pdf') || isPdfUrl) {
    // 多读 1 字节：超过 MAX_PDF 的文件交给 importFromPdfBytes 报「超过上限」，而不是先整个下载完
    const bytes = await readBytesCapped(res, MAX_PDF + 1)
    const r = await importFromPdfBytes(bytes, titleFromUrl(raw))
    title = r.title
    pdfImages = r.images
    detail = `PDF · ${fmtSize(r.bytes)} · ${r.pages} 页 · ${r.chars.toLocaleString()} 字符`
    slug = makeSlug(title, url) // 与 finalizeImport 的落库 slug 同源，图片引用才不会 404
    md = weaveImages(r.blocks, pdfImages, slug, t0).replace(/\n{3,}/g, '\n\n')
    if (md.length > MAX_TEXT) {
      preNotice = `PDF 较长，已收录前 ${MAX_TEXT / 10000} 万字符`
      md = md.slice(0, MAX_TEXT)
    }
  } else if (/text\/plain/i.test(ct) || /\.(md|markdown|txt)(\?|#|$)/i.test(raw)) {
    // 多读 1 字符：让 importFromPlainText 仍能识别「超长已截断」并给出提示
    const r = importFromPlainText(await readTextCapped(res, MAX_TEXT + 1), linkBase)
    md = r.md
    title = r.title
    detail = `Markdown 原文 · ${r.chars.toLocaleString()} 字符`
  } else {
    const r = await importFromHtml(res, url)
    md = r.md
    title = r.title
    detail = `网页 · ${r.chars.toLocaleString()} 字符`
  }
  if (!slug) slug = makeSlug(title, url)
  onStep?.({ phase: 'extract', text: `正文提取 · ${detail}` })
  console.log(`[docs-import] fetch+extract ${((Date.now() - t0) / 1000).toFixed(1)}s ${detail} ${raw}`)

  return finalizeImport(md, title, slug, url, '收录自', wantTranslate, onStep, raw, preNotice, pdfImages)
}

/** 粘贴/上传文本收录：跳过抓取，直接进共用核心（标题选填，自动取首个 # 标题兜底日期）。 */
export async function importFromText(
  content: string,
  titleHint: string,
  wantTranslate: boolean,
  sourceLabel: string,
  onStep?: (s: ImportStep) => void
): Promise<ImportResult> {
  const md = content.trim()
  onStep?.({ phase: 'extract', text: `内容读取 · ${md.length.toLocaleString()} 字符` })
  if (md.replace(/\s/g, '').length < 50) {
    throw new Error('内容太短（去空白不足 50 字符），无需收录')
  }
  let notice = ''
  let body = md
  if (body.length > MAX_TEXT) {
    notice = `内容较长，已收录前 ${MAX_TEXT / 10000} 万字符`
    body = body.slice(0, MAX_TEXT)
  }
  const head = body.match(/^#\s+(.+)$/m)?.[1]?.trim()
  const title = (titleHint.trim() || head || `${sourceLabel} · ${new Date().toISOString().slice(0, 10)}`).slice(0, 80)
  const slug = makeSlug(title, `${sourceLabel}:${title}:${Date.now()}`)
  return finalizeImport(body, title, slug, '', sourceLabel, wantTranslate, onStep, 'text', notice)
}

/** 本地上传 PDF 收录：复用结构化提取全套（分栏/代码块/图表渲染）。 */
export async function importFromPdfFile(
  bytes: Uint8Array,
  fileName: string,
  wantTranslate: boolean,
  onStep?: (s: ImportStep) => void
): Promise<ImportResult> {
  onStep?.({ phase: 'fetch', text: `读取 PDF · ${fmtSize(bytes.byteLength)}` })
  const fallbackTitle = fileName.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim() || 'PDF 文档'
  const r = await importFromPdfBytes(bytes, fallbackTitle)
  onStep?.({
    phase: 'extract',
    text: `正文提取 · PDF · ${fmtSize(r.bytes)} · ${r.pages} 页 · ${r.chars.toLocaleString()} 字符`
  })
  const slug = makeSlug(r.title, `file:${fileName}`)
  let md = weaveImages(r.blocks, r.images, slug, Date.now()).replace(/\n{3,}/g, '\n\n')
  let preNotice = ''
  if (md.length > MAX_TEXT) {
    preNotice = `PDF 较长，已收录前 ${MAX_TEXT / 10000} 万字符`
    md = md.slice(0, MAX_TEXT)
  }
  return finalizeImport(md, r.title, slug, '', '本地上传', wantTranslate, onStep, 'pdf-file', preNotice, r.images)
}

/** 收录共用核心：语言检测 → 可选翻译（步骤上报）→ 出处块。三入口共用；slug 由调用方生成并保证与图片引用一致。 */
async function finalizeImport(
  md: string,
  title: string,
  slug: string,
  sourceUrl: string,
  sourceLabel: string,
  wantTranslate: boolean,
  onStep?: (s: ImportStep) => void,
  logTag = '',
  preNotice = '',
  images: PdfImage[] = []
): Promise<ImportResult> {
  const totalLen = md.replace(/\s/g, '').length
  const cnCount = (md.match(/[\u4e00-\u9fa5]/g) || []).length
  const isEnglish = totalLen > 0 && cnCount / totalLen < 0.1
  let translated = false
  let notice = preNotice
  if (wantTranslate && isEnglish) {
    const tt = Date.now()
    try {
      md = await translateMarkdown(md, {
        onStart: (total) => onStep?.({ phase: 'detect', text: `语言检测 · 英文，将翻译 ${total} 段` }),
        onProgress: (done, total) => onStep?.({ phase: 'translate', text: '翻译中', progress: `${done}/${total}` })
      })
      translated = true
      const secs = ((Date.now() - tt) / 1000).toFixed(0)
      onStep?.({ phase: 'translate-done', text: `翻译完成 · ${secs}s` })
      console.log(`[docs-import] translate ${secs}s ${logTag}`)
    } catch (e) {
      console.error(`[docs-import] translate 失败（已收录原文）${logTag}:`, e instanceof Error ? e.message : e)
      notice = notice ? `${notice}；翻译失败已收录原文` : '翻译失败，已收录原文，稍后可手动处理'
    }
  } else {
    onStep?.({
      phase: 'detect',
      text: isEnglish ? '语言检测 · 英文，未勾选翻译，保留原文' : '语言检测 · 中文，跳过翻译'
    })
  }
  const content = sourceUrl
    ? `> ${translated ? '译自' : '收录自'}：[${title}](${sourceUrl})\n\n${md}`
    : `> ${sourceLabel} · ${new Date().toISOString().slice(0, 10)}\n\n${md}`
  return { slug, title, content, translated, notice, images }
}

/** 网页分支：linkedom 建 DOM → readability 提正文 → turndown 转 Markdown；链接基准用重定向后的最终地址。 */
async function importFromHtml(
  res: { body: ReadableStream<Uint8Array> | null; url?: string },
  url: string
): Promise<{ md: string; title: string; chars: number }> {
  const html = await readTextCapped(res, MAX_HTML)
  const { document } = parseHTML(html)
  document.querySelectorAll('script,style,noscript,iframe,button,form,nav,footer,aside').forEach((el) => el.remove())
  const article = new Readability(document).parse()
  const textLen = (article?.textContent || '').replace(/\s/g, '').length
  if (!article || !article.content || textLen < 200) {
    throw new Error('抓不到正文（登录墙或纯 JS 渲染页），可以改用「粘贴文本」或「上传文件」收录')
  }
  const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' })
  // 相对路径转源站绝对地址（基准优先用重定向后的最终地址；代码块内示例链接不受影响）
  const md = absolutizeLinks(turndown.turndown(article.content).trim(), res.url || url)
  const title = (article.title || url).trim()
  return { md, title, chars: md.replace(/\s/g, '').length }
}

/** 纯文本/Markdown 直收：原文即 Markdown，跳过 readability；标题取首个 # 或文件名；相对链接转源站绝对地址。 */
function importFromPlainText(text: string, url: string): { md: string; title: string; chars: number } {
  const md = absolutizeLinks(text.trim(), url)
  if (md.replace(/\s/g, '').length < 200) {
    throw new Error('文本内容太短（去空白不足 200 字符），无需收录')
  }
  const head = md.match(/^#\s+(.+)$/m)?.[1]?.trim()
  const title = (head || titleFromUrl(url)).slice(0, 80)
  return { md, title, chars: md.replace(/\s/g, '').length }
}

// --- PDF 结构化提取 ---

/** unpdf 文本项的最小结构（结构化类型兼容其导出）。 */
interface PdfItem {
  str: string
  x: number
  y: number
  width: number
  fontSize: number
  fontFamily: string
}

/** PDF 页内聚合出的一行。 */
interface PdfLine {
  text: string
  mono: boolean
  fontSize: number
  x: number
  y: number
  page: number
  col: 0 | 1
}

/** 等宽字体关键词（fontFamily 命中即判代码行）。 */
const MONO_RE = /mono|courier|consolas|menlo|source code|jetbrains|fira|roboto mono/i

/** 列表项前缀（圆点 / 破折号 / 有序编号）。 */
const LIST_RE = /^([•·▪‣◦]|[-–—]\s|\d{1,2}[.)]\s)/

/** 代码特征：语法符号密度高或赋值语句开头（PDF 无字体名可用，靠内容特征识别）。 */
function looksCode(t: string): boolean {
  if (t.length > 100) return false
  if (/[\u201c\u201d\u2018\u2019\uff08\uff09]/.test(t)) return false // 含弯引号/全角括号的是自然语言（含 {{}} 的说明句也命中此规则）
  const stripped = t.replace(/\{\{[^}]*\}\}/g, '') // {{模板变量}} 不算代码符号
  const symbols = (stripped.match(/[{}[\]();=<>|_]/g) || []).length
  if (stripped.length >= 8 && symbols / stripped.length > 0.15) return true
  return /^[A-Za-z_]\w*\s*=[^=]/.test(t)
}

/** 标题跨行合并拼接：中文直连、英文补空格。 */
const titleJoin = (a: string, b: string) =>
  /[\u4e00-\u9fa5]$/.test(a) && /^[\u4e00-\u9fa5]/.test(b) ? a + b : `${a} ${b}`

/** 数组众数（正文基准字号用）。 */
function modeOf(arr: number[]): number {
  const freq = new Map<number, number>()
  let best = 0
  let bestN = 0
  for (const v of arr) {
    const n = (freq.get(v) || 0) + 1
    freq.set(v, n)
    if (n > bestN) {
      best = v
      bestN = n
    }
  }
  return best
}

/** 一页 items 按 x 大空隙分栏（左→右）；空隙不足或右栏内容过少则不分（避免把页码列当栏）。 */
function splitColumns(items: PdfItem[]): PdfItem[][] {
  if (items.length < 20) return [items]
  const centers = [...items].sort((a, b) => a.x + a.width / 2 - (b.x + b.width / 2))
  let bestGap = 0
  let bestIdx = -1
  for (let i = 1; i < centers.length; i++) {
    const gap = centers[i].x - (centers[i - 1].x + centers[i - 1].width)
    if (gap > bestGap) {
      bestGap = gap
      bestIdx = i
    }
  }
  if (bestGap < 60) return [items]
  const left = centers.slice(0, bestIdx)
  const right = centers.slice(bestIdx)
  const leftChars = left.reduce((s, i) => s + i.str.trim().length, 0)
  const rightChars = right.reduce((s, i) => s + i.str.trim().length, 0)
  if (rightChars < Math.max(80, leftChars * 0.15)) return [items]
  return [left, right]
}

/** 一页（一栏）的 text items 聚成行：y 相近归一行，行内按 x 拼接（间隙补空格）。 */
function itemsToLines(items: PdfItem[], page: number, col: 0 | 1 = 0): PdfLine[] {
  const valid = items.filter((i) => i.str.trim()) as PdfItem[]
  const sorted = [...valid].sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: { items: PdfItem[]; y: number; fontSize: number }[] = []
  for (const it of sorted) {
    const last = rows[rows.length - 1]
    if (last && Math.abs(last.y - it.y) <= Math.max(last.fontSize, it.fontSize) * 0.5) {
      last.items.push(it)
      last.fontSize = Math.max(last.fontSize, it.fontSize)
    } else {
      rows.push({ items: [it], y: it.y, fontSize: it.fontSize })
    }
  }
  return rows
    .map((row) => {
      row.items.sort((a, b) => a.x - b.x)
      let text = ''
      let prevEnd = -Infinity
      for (const it of row.items) {
        if (text && it.x - prevEnd > it.fontSize * 0.25) text += ' '
        text += it.str
        prevEnd = it.x + it.width
      }
      text = text.replace(/\s+/g, ' ').trim() // pdf.js 的 item.str 可能自带内嵌换行，一并归空格
      if (!text) return null
      const freq = new Map<string, number>()
      for (const it of row.items) freq.set(it.fontFamily, (freq.get(it.fontFamily) || 0) + it.str.length)
      const mainFont = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || ''
      return {
        text,
        mono: MONO_RE.test(mainFont),
        fontSize: Math.max(...row.items.map((i) => i.fontSize)),
        x: Math.min(...row.items.map((i) => i.x)),
        y: row.y,
        page,
        col
      } satisfies PdfLine
    })
    .filter((l): l is PdfLine => !!l)
}

/** 行流水 → Markdown：剔除页眉页脚与目录块，标题分档、等宽连行成代码块、列表、段落归并。 */
function linesToMarkdown(all: PdfLine[]): string {
  // 1. 页眉页脚：去掉行首页码归一后，跨 ≥3 页重复的短行；纯数字行（页码）剔除
  const seen = new Map<string, Set<number>>()
  for (const l of all) {
    if (l.text.length > 60) continue
    const key = l.text.replace(/^\d+\s*/, '').trim()
    if (!key) continue
    if (!seen.has(key)) seen.set(key, new Set())
    seen.get(key)!.add(l.page)
  }
  const noisy = new Set([...seen.entries()].filter(([, p]) => p.size >= 3).map(([k]) => k))
  const lines = all.filter((l) => {
    if (/^\d{1,4}$/.test(l.text)) return false
    return !noisy.has(l.text.replace(/^\d+\s*/, '').trim())
  })

  // 2. 目录块：「目录/Contents」行之后连续「短行 + 行尾页码」整体剔除
  const tocIdx = lines.findIndex((l) => /^(目录|contents|table of contents)$/i.test(l.text))
  if (tocIdx >= 0) {
    let i = tocIdx + 1
    while (i < lines.length && i - tocIdx <= 30) {
      const l = lines[i]
      if (/\s\d{1,3}$/.test(l.text) && l.text.length <= 80 && !/[.!?。]$/.test(l.text)) i++
      else break
    }
    lines.splice(tocIdx, i - tocIdx)
  }

  // 3. 标题分档：字号 ≥ 正文众数×1.25 的短行为标题，最大档 ##、其余 ###（仅左栏正文）
  const bodyFont = modeOf(lines.filter((l) => l.col === 0 && !l.mono).map((l) => Math.round(l.fontSize * 2) / 2)) || 12
  const headSizes = [
    ...new Set(
      lines
        .filter((l) => l.col === 0 && !l.mono && l.fontSize >= bodyFont * 1.25 && l.text.length <= 60)
        .map((l) => l.fontSize)
    )
  ].sort((a, b) => b - a)
  const isHead = (l: PdfLine) =>
    headSizes.length > 0 && l.col === 0 && !l.mono && l.fontSize >= bodyFont * 1.25 && l.text.length <= 60
  const headLevel = (l: PdfLine) => (headSizes.length > 1 && l.fontSize < headSizes[0] ? '###' : '##')

  const out: MdBlock[] = []
  let para = ''
  let paraPage = 0
  let paraY = 0
  const flush = () => {
    if (para.trim()) out.push({ text: para.trim(), page: paraPage, y: paraY })
    para = ''
  }
  /** 跨行拼接：连字符断行修复、英文词间补空格、中文直连。 */
  const join = (a: string, b: string) => {
    if (/[A-Za-z]-$/.test(a) && /^[a-z]/.test(b)) return a.slice(0, -1) + b
    if (/[A-Za-z0-9,.;:!?)\]]$/.test(a) && /^[A-Za-z0-9(\[]/.test(b)) return `${a} ${b}`
    return a + b
  }
  /** 代码行去掉图框编号前缀（「5 tools=...」→「tools=...」）。 */
  const stripNum = (s: string) => s.replace(/^\d{1,2}\s+(?=[A-Za-z_])/, '')

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    // 右栏（示例/代码卡片栏）：整群成块，多数行有代码特征 → 代码块，否则引用块
    if (l.col === 1) {
      flush()
      const start = i
      const buf: PdfLine[] = []
      while (i < lines.length && lines[i].col === 1) buf.push(lines[i++])
      i--
      const rows = buf.filter((b) => b.text.length > 2) // 图页标注碎片（「5」「=」）不进块
      const codeRows = rows.filter((b) => b.mono || looksCode(b.text))
      const quoteRows = rows.filter((b) => !(b.mono || looksCode(b.text)))
      if (codeRows.length * 2 >= rows.length) {
        // 主体是代码：代码行进代码块（剥掉图框编号前缀），说明句单独成引用块
        out.push({
          text: `\`\`\`\n${codeRows.map((b) => stripNum(b.text)).join('\n')}\n\`\`\``,
          page: lines[start].page,
          y: lines[start].y
        })
        if (quoteRows.length)
          out.push({
            text: quoteRows.map((b) => `> ${b.text}`).join('\n'),
            page: lines[start].page,
            y: lines[start].y
          })
      } else {
        out.push({ text: rows.map((b) => `> ${b.text}`).join('\n'), page: lines[start].page, y: lines[start].y })
      }
      continue
    }
    if (l.mono || looksCode(l.text)) {
      flush()
      const start = i
      const buf: string[] = []
      while (i < lines.length && (lines[i].mono || looksCode(lines[i].text))) buf.push(stripNum(lines[i++].text))
      i--
      out.push({ text: `\`\`\`\n${buf.join('\n')}\n\`\`\``, page: lines[start].page, y: lines[start].y })
      continue
    }
    if (isHead(l)) {
      flush()
      // 大字标题常因设计排版断行（如「构建/智能体的/实用指南」），同页同字号相邻行合并
      const buf = [l.text]
      let lastY = l.y
      let j = i + 1
      while (
        j < lines.length &&
        isHead(lines[j]) &&
        !looksCode(lines[j].text) &&
        lines[j].page === l.page &&
        lines[j].fontSize === l.fontSize &&
        lastY - lines[j].y <= l.fontSize * 1.5
      ) {
        buf.push(lines[j].text)
        lastY = lines[j].y
        j++
      }
      i = j - 1
      out.push({ text: `${headLevel(l)} ${buf.reduce(titleJoin)}`, page: l.page, y: l.y })
      continue
    }
    if (LIST_RE.test(l.text)) {
      flush()
      const start = i
      const buf: string[] = []
      while (i < lines.length && LIST_RE.test(lines[i].text)) {
        buf.push(lines[i++].text.replace(/^([•·▪‣◦]|[-–—])\s*/, '- '))
      }
      i--
      out.push({ text: buf.join('\n'), page: lines[start].page, y: lines[start].y })
      continue
    }
    // 段落：行距超 1.6 倍字号（空行/新段）或上文是块级元素 → 断段
    const prev = lines[i - 1]
    const newPara =
      !para ||
      !prev ||
      prev.mono ||
      isHead(prev) ||
      LIST_RE.test(prev.text) ||
      (prev.page === l.page && prev.y - l.y > prev.fontSize * 1.6)
    if (newPara) flush()
    if (!para) {
      paraPage = l.page
      paraY = l.y
    }
    para = para ? join(para, l.text) : l.text
  }
  flush()
  return out
}

/** 逐页导出 PNG 图片：过滤小图标，上限 30 张、单张 2MB；单页失败静默跳过。 */
async function extractPdfImages(
  pdf: Awaited<ReturnType<typeof getDocumentProxy>>,
  pages: number
): Promise<PdfImage[]> {
  const imgs: PdfImage[] = []
  for (let p = 1; p <= pages && imgs.length < 30; p++) {
    try {
      const list = await extractImages(pdf as never, p, { format: 'png' })
      for (const img of list) {
        if (imgs.length >= 30) break
        if (img.width < 60 || img.height < 60) continue
        if (img.data.byteLength < 8192) continue // 小于 8KB 多为渐变/装饰素材块，无信息量
        if (img.data.byteLength > 2 * 1024 * 1024) continue
        imgs.push({ name: `p${p}-${imgs.length + 1}.png`, page: p, y: img.bounds?.y ?? 0, data: img.data })
      }
    } catch {} // 某页图片解码失败不影响正文收录
  }
  return imgs
}

/** 图表页整页渲染：scale 2 高清 PNG，矢量架构图唯一可靠入口；单页失败静默跳过。 */
async function renderChartPages(
  pdf: Awaited<ReturnType<typeof getDocumentProxy>>,
  chartPages: number[]
): Promise<PdfImage[]> {
  const imgs: PdfImage[] = []
  for (const p of chartPages) {
    try {
      const data = await renderPageAsImage(pdf, p, {
        canvasImport: () => import('@napi-rs/canvas'),
        scale: 2,
        format: 'png'
      })
      imgs.push({ name: `page-${p}.png`, page: p, y: -1, data }) // y=-1 排在该页文本之后
    } catch {} // 渲染失败不影响正文收录
  }
  return imgs
}

/** 文本块与图片按页面坐标交织（page 升序、页内 y 降序）；图片 URL 带 ?v= 收录时间戳，重收同 slug 时击穿 immutable 旧缓存。 */
function weaveImages(blocks: MdBlock[], images: PdfImage[], slug: string, version: number): string {
  const pieces = [
    ...blocks.map((b) => ({ page: b.page, y: b.y, text: b.text })),
    ...images.map((img) => ({
      page: img.page,
      y: img.y,
      text: `![配图](/api/docs/assets/${slug}/${img.name}?v=${version})`
    }))
  ]
  return pieces
    .sort((a, b) => a.page - b.page || b.y - a.y)
    .map((p) => p.text)
    .join('\n\n')
}

/** PDF 结构化提取（字节入参，网址/上传共用）：行聚类 → 去噪 → 标题/代码/列表 + 图片导出；超大文件与扫描件给语义报错。 */
async function importFromPdfBytes(
  bytes: Uint8Array,
  titleFallback: string
): Promise<{
  blocks: MdBlock[]
  images: PdfImage[]
  title: string
  bytes: number
  pages: number
  chars: number
}> {
  const size = bytes.byteLength // pdf.js 会 transfer 接走 buffer（detach 后 byteLength 归 0），必须先取
  if (size > MAX_PDF) {
    throw new Error(`PDF 超过 ${Math.round(MAX_PDF / 1024 / 1024)}MB 上限，暂不支持收录`)
  }
  let lines: PdfLine[] = []
  let images: PdfImage[] = []
  let pages = 0
  try {
    const pdf = await getDocumentProxy(bytes)
    const r = await extractTextItems(pdf)
    pages = r.totalPages
    r.items.forEach((pageItems, i) => {
      const p = i + 1
      splitColumns(pageItems as PdfItem[]).forEach((colItems, ci) =>
        lines.push(...itemsToLines(colItems, p, ci as 0 | 1))
      )
    })
    images = await extractPdfImages(pdf, pages)
    // 图表页（矢量图唯一可靠入口）：文本量极少的页整页高清渲染
    const pageChars = new Map<number, number>()
    for (const l of lines) pageChars.set(l.page, (pageChars.get(l.page) || 0) + l.text.length)
    const chartPages: number[] = []
    for (let p = 2; p <= pages - 1 && chartPages.length < 15; p++) {
      if ((pageChars.get(p) || 0) < 400) chartPages.push(p)
    }
    images.push(...(await renderChartPages(pdf, chartPages)))
  } catch (e) {
    throw new Error(`PDF 解析失败（${e instanceof Error ? e.message : '未知原因'}）`)
  }
  const blocks = linesToMarkdown(lines)
  const chars = blocks.map((b) => b.text).join('\n').replace(/\s/g, '').length
  if (chars < 200) {
    throw new Error('PDF 里提不出正文（可能是扫描件/图片型 PDF），暂不支持收录')
  }
  return { blocks, images, title: titleFallback, bytes: size, pages, chars }
}

/** 分段翻译：抽出代码块（占位符替代）→ 行边界分片 → 并发 3 路 llmChat（单片失败退避重试一次）→ 按序拼回。翻译失败向上抛。 */
async function translateMarkdown(
  md: string,
  hooks: { onStart?: (total: number) => void; onProgress?: (done: number, total: number) => void } = {}
): Promise<string> {
  const codes: string[] = []
  const masked = md.replace(/```[\s\S]*?```/g, (m) => {
    codes.push(m)
    return `\n@@CODE${codes.length - 1}@@\n`
  })
  const chunks = chunkByLines(masked)
  hooks.onStart?.(chunks.length)
  const CONCURRENCY = 3
  const out: string[] = new Array(chunks.length)
  let next = 0
  let done = 0
  const ac = new AbortController() // 一片失败即广播取消，其余并发片不再白烧 token
  /** 单片调用：失败退避 2s 重试一次，仍失败向上抛（限流/网络抖动可自愈）。 */
  async function chatWithRetry(i: number, content: string): Promise<string> {
    const msgs = [
      { role: 'system', content: TRANSLATE_SYSTEM },
      { role: 'user', content }
    ]
    try {
      return await llmChat(msgs, { temperature: 0.3 }, ac.signal)
    } catch (e) {
      if (ac.signal.aborted) throw e // 已被取消，不再重试
      console.warn(`[docs-import] 翻译分片 ${i} 首次失败，重试中: ${e instanceof Error ? e.message : e}`)
      await new Promise((r) => setTimeout(r, 2000))
      return await llmChat(msgs, { temperature: 0.3 }, ac.signal)
    }
  }
  async function worker() {
    while (next < chunks.length) {
      const i = next++
      out[i] = (await chatWithRetry(i, chunks[i])).trim()
      done++
      hooks.onProgress?.(done, chunks.length)
    }
  }
  try {
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, worker))
  } catch (e) {
    ac.abort()
    throw e
  }
  let translated = out.join('\n\n')
  codes.forEach((code, i) => {
    translated = translated.replace(`@@CODE${i}@@`, code)
  })
  return translated
}

/** 行边界分片，单片不超过 CHUNK_MAX 字符。 */
function chunkByLines(md: string, max = CHUNK_MAX): string[] {
  const lines = md.split('\n')
  const chunks: string[] = []
  let cur = ''
  for (const line of lines) {
    if (cur && cur.length + line.length > max) {
      chunks.push(cur)
      cur = ''
    }
    cur += `${line}\n`
  }
  if (cur.trim()) chunks.push(cur)
  return chunks
}

/** slug：标题英文化 + URL 短哈希，人类可读且基本不撞车。 */
function makeSlug(title: string, url: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  const hash = createHash('md5').update(url).digest('base64url').slice(0, 6)
  return `${base || 'doc'}-${hash}`
}
