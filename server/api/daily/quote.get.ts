// 当日一言：v1.hitokoto.cn 按日期缓存（一天一句），失败回落本地句库
import { defineEventHandler } from 'h3'
interface QuotePayload {
  text: string
  from: string
  fromWho: string
}

/** 本地备用句库：API 不可用时按日期确定性取一条，保证同一天稳定 */
const FALLBACKS: QuotePayload[] = [
  { text: '路漫漫其修远兮，吾将上下而求索', from: '离骚', fromWho: '屈原' },
  { text: '纸上得来终觉浅，绝知此事要躬行', from: '冬夜读书示子聿', fromWho: '陆游' },
  { text: '问渠那得清如许，为有源头活水来', from: '观书有感', fromWho: '朱熹' },
  { text: '不畏浮云遮望眼，自缘身在最高层', from: '登飞来峰', fromWho: '王安石' },
  { text: '凡心所向，素履所往', from: '尘曲', fromWho: '七堇年' },
  { text: '日日行不怕千万里，常常做不怕千万事', from: '格言联璧', fromWho: '金缨' }
]

/** 当天日期键（本地时区），作为「一天一句」的缓存标识 */
function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

let cache: { key: string; payload: QuotePayload } | null = null

export default defineEventHandler(async (): Promise<QuotePayload> => {
  const key = dateKey()
  if (cache && cache.key === key) return cache.payload
  try {
    const res = await $fetch<{ hitokoto: string; from?: string; from_who?: string }>(
      'https://v1.hitokoto.cn/?c=d&c=h&max_length=36',
      { timeout: 3000 }
    )
    cache = {
      key,
      payload: { text: res.hitokoto, from: res.from || '一言', fromWho: res.from_who || '' }
    }
  } catch {
    const dayIndex = Math.floor(Date.now() / 86400000)
    cache = { key, payload: FALLBACKS[dayIndex % FALLBACKS.length] }
  }
  return cache.payload
})
