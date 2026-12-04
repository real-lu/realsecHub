import { createError } from '#imports'
import { lookup as dnsLookup } from 'node:dns'
import { lookup } from 'node:dns/promises'
import type { LookupFunction } from 'node:net'
import { Agent } from 'undici'

/**
 * 抓取地址防护：服务器只代抓公网 http(s) 地址，防 SSRF 探内网 / 云元数据。
 * 两道闸：请求前 assertPublicUrl（字面 + 解析结果，快速给出中文报错）；
 * 建连时 publicOnlyLookup（真正连接前再查一次，堵 DNS 重绑定与 302 跳到内网）。
 */

/** IPv4 前两段是否落在回环 / 私有 / CGNAT（含阿里云元数据 100.100.100.200）/ 链路本地 / 基准测试段。 */
function isPrivateV4(a: number, b: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19))
  )
}

/** 是否本机或私有地址（IPv4 常见段 + IPv6 本地/链路本地/唯一本地，兼容 ::ffff:1.2.3.4 映射写法）。 */
export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '')
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true
  const mapped = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  const v = (mapped ? mapped[1] : h).split('.').map(Number)
  if (v.length === 4 && v.every((n) => Number.isInteger(n))) {
    const [a = -1, b = -1] = v
    return isPrivateV4(a, b)
  }
  return h === '::1' || h === '::' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h)
}

/** 请求前校验抓取地址必须是公网 http(s)；不合法直接抛 400。 */
export async function assertPublicUrl(url: string): Promise<void> {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw createError({ statusCode: 400, statusMessage: '网址不合法' })
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw createError({ statusCode: 400, statusMessage: '只支持 http / https 地址' })
  }
  if (isPrivateHost(u.hostname)) {
    throw createError({ statusCode: 400, statusMessage: '不能抓取内网地址' })
  }
  try {
    const rows = await lookup(u.hostname, { all: true })
    if (rows.some((r) => isPrivateHost(r.address))) {
      throw createError({ statusCode: 400, statusMessage: '不能抓取内网地址' })
    }
  } catch (e) {
    if ((e as { statusCode?: number }).statusCode) throw e
    throw createError({ statusCode: 400, statusMessage: '域名解析失败' })
  }
}

/** 建连时的 DNS 解析钩子：只放行解析到公网的地址，所有解析结果都是内网就拒绝。 */
export const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { family: options.family, all: true }, (err, rows) => {
    if (err) return callback(err, [], undefined)
    const hit = rows.find((r) => !isPrivateHost(r.address))
    if (!hit) {
      const e = new Error('目标解析到内网地址，已拒绝') as NodeJS.ErrnoException
      e.code = 'ESSRF'
      return callback(e, [], undefined)
    }
    // Node 20+ 默认 autoSelectFamily 会要 all:true 并期待数组；否则要 address + family
    if (options.all) callback(null, [hit], undefined)
    else callback(null, hit.address, hit.family)
  })
}

/** 直连抓取专用 Agent：所有连接（含 302 跳转后的目标）都经过 publicOnlyLookup。 */
export const safeDirectAgent = new Agent({ connect: { lookup: publicOnlyLookup } })

/** 响应体只要前 maxBytes 字节：读到上限就断开连接，超大文件 / 302 跳到大文件不会整个读进内存。 */
export async function readBytesCapped(
  res: { body: ReadableStream<Uint8Array> | null },
  maxBytes: number
): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let got = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const take = Math.min(value.byteLength, maxBytes - got)
      chunks.push(take === value.byteLength ? value : value.subarray(0, take))
      got += take
      if (got >= maxBytes) break
    }
  } finally {
    reader.cancel().catch(() => {})
  }
  const out = new Uint8Array(got)
  let off = 0
  for (const c of chunks) {
    out.set(c, off)
    off += c.byteLength
  }
  return out
}

/** 文本版：按「字符数」封顶读取（UTF-8 一个字符最多 3 字节，多读 2 倍保证不截坏多字节字符）。 */
export async function readTextCapped(
  res: { body: ReadableStream<Uint8Array> | null },
  maxChars: number
): Promise<string> {
  const bytes = await readBytesCapped(res, maxChars * 3)
  return new TextDecoder().decode(bytes).slice(0, maxChars)
}
