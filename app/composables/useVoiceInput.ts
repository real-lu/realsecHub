/**
 * 语音输入录音状态机：麦克风 PCM 采集 → 16kHz 单声道 16bit WAV 编码 → 上传转写 → 回调文本。
 *
 * 设计要点：
 *  - 全局单例互斥：同一时间只允许一路录音，新开麦会静默掐掉旧会话（防两个输入框抢麦克风）
 *  - 28 秒自动截停（智谱 ASR 上限 30s，留 2s 余量）
 *  - 16kHz 单声道 30s 约 940KB，远低于 25MB 上限
 *  - ScriptProcessor 虽标记废弃但全浏览器可靠，且保留实时 PCM（V2 波形动画要用）
 */

import { onScopeDispose, ref } from 'vue'
interface VoiceInputOptions {
  /** 转写完成的文本回调（空文本不会触发）。 */
  onTranscript?: (text: string) => void
}

type VoiceStatus = 'idle' | 'recording' | 'uploading'

/** 模块级当前录音会话，跨组件实例互斥。 */
let activeSession: { abort: () => void } | null = null

const TARGET_RATE = 16000
const MAX_SECONDS = 28
const MIN_SECONDS = 0.3

/** 从错误对象提取给用户看的消息（覆盖常见权限/设备场景）。 */
function micErrorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return '麦克风权限被拒，请在浏览器地址栏允许（需 localhost 或 https）'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return '未检测到麦克风设备'
  if (name === 'NotReadableError') return '麦克风被其他应用占用'
  return e instanceof Error ? `录音失败：${e.message}` : '录音失败'
}

/** 线性插值降采样到 16kHz（AudioContext 不支持指定采样率时的兜底）。 */
function downsample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (toRate >= fromRate) return input
  const ratio = fromRate / toRate
  const out = new Float32Array(Math.floor(input.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const pos = i * ratio
    const idx = Math.floor(pos)
    const frac = pos - idx
    const a = input[idx] ?? 0
    const b = input[idx + 1] ?? a
    out[i] = a + (b - a) * frac
  }
  return out
}

/** Float32 PCM [-1,1] 编码为带 44 字节标准头的 16bit 单声道 WAV。 */
function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buf)
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i))
  }
  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // 单声道
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // byteRate = rate * channels * bits/8
  view.setUint16(32, 2, true) // blockAlign
  view.setUint16(34, 16, true) // bits per sample
  writeStr(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  let off = 44
  for (let i = 0; i < samples.length; i++, off += 2) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0))
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([buf], { type: 'audio/wav' })
}

/** 语音输入：toggle 控制开始/结束，status/seconds/error 驱动 UI。 */
export function useVoiceInput(opts: VoiceInputOptions = {}) {
  const status = ref<VoiceStatus>('idle')
  const seconds = ref(0)
  const error = ref('')

  /** 浏览器支持判定（非安全上下文或无 API 时组件整组隐藏用）。 */
  const supported =
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    (typeof window === 'undefined' || window.isSecureContext)

  let stream: MediaStream | null = null
  let ctx: AudioContext | null = null
  let processor: ScriptProcessorNode | null = null
  let timer: ReturnType<typeof setInterval> | null = null
  let chunks: Float32Array[] = []
  let sampleCount = 0
  let startedAt = 0
  let peak = 0

  /** 彻底释放音频资源（麦克风指示灯熄灭），discard=true 时不上传。 */
  function cleanup() {
    if (timer) clearInterval(timer)
    timer = null
    processor?.disconnect()
    processor = null
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    ctx?.close().catch(() => {})
    ctx = null
    if (activeSession && activeSession.abort === sessionAbort) activeSession = null
  }

  /** 清空上一轮采集的缓冲与计数（每次开录前 / 各结束路径调用，防止跨轮叠加）。 */
  function resetCapture() {
    chunks = []
    sampleCount = 0
    peak = 0
  }

  function sessionAbort() {
    cleanup()
    status.value = 'idle'
    seconds.value = 0
  }

  /** 停止录音并把已采音频上传转写。 */
  async function stopAndUpload() {
    const rate = ctx?.sampleRate ?? TARGET_RATE
    const total = sampleCount
    const level = peak
    cleanup()

    if (total / rate < MIN_SECONDS) {
      resetCapture()
      status.value = 'idle'
      seconds.value = 0
      error.value = '录音太短，点一下再说'
      return
    }

    // 拼接分片 → 必要时降采样 → WAV
    const merged = new Float32Array(total)
    let off = 0
    for (const c of chunks) {
      merged.set(c, off)
      off += c.length
    }
    resetCapture()
    const samples = rate === TARGET_RATE ? merged : downsample(merged, rate, TARGET_RATE)
    const wav = encodeWav(samples, TARGET_RATE)

    status.value = 'uploading'
    try {
      const form = new FormData()
      form.append('file', wav, 'speech.wav')
      const res = await $fetch<{ text: string }>('/api/voice/transcribe', {
        method: 'POST',
        body: form
      })
      const text = res.text.trim()
      if (!text) {
        // 空结果分两种：压根没采到声音（系统输入设备问题）vs 采到了但没识别
        error.value =
          level < 0.01
            ? '没采到声音：检查系统麦克风输入设备或是否被静音'
            : '没有识别到内容，再试一次'
      } else {
        opts.onTranscript?.(text)
      }
    } catch (e: unknown) {
      const err = e as { data?: { message?: string }; message?: string }
      error.value = err?.data?.message || err?.message || '转写失败，请重试'
    } finally {
      status.value = 'idle'
      seconds.value = 0
    }
  }

  /** 开始录音（若别处正在录，先静默掐掉）。 */
  async function start() {
    error.value = ''
    if (activeSession) activeSession.abort()
    resetCapture()

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (e: unknown) {
      error.value = micErrorMessage(e)
      return
    }

    // 用设备默认采样率创建：强制 16k 时 createMediaStreamSource 的重采样
    // 在部分 Chrome/Safari 上会产出全零静音；停止时统一软件降采样到 16k
    ctx = new AudioContext()
    if (ctx.state === 'suspended') await ctx.resume()

    const source = ctx.createMediaStreamSource(stream)
    processor = ctx.createScriptProcessor(4096, 1, 1)
    processor.onaudioprocess = (ev) => {
      const ch = ev.inputBuffer.getChannelData(0)
      chunks.push(new Float32Array(ch))
      sampleCount += ch.length
      for (let i = 0; i < ch.length; i += 16) {
        const v = Math.abs(ch[i] ?? 0)
        if (v > peak) peak = v
      }
    }
    // ScriptProcessor 必须接入 destination 才回调；经零增益节点避免麦克风外放啸叫
    const mute = ctx.createGain()
    mute.gain.value = 0
    source.connect(processor)
    processor.connect(mute)
    mute.connect(ctx.destination)

    startedAt = performance.now()
    status.value = 'recording'
    seconds.value = 0
    timer = setInterval(() => {
      seconds.value = Math.floor((performance.now() - startedAt) / 1000)
      if (seconds.value >= MAX_SECONDS) {
        clearInterval(timer!)
        timer = null
        stopAndUpload()
      }
    }, 200)

    activeSession = { abort: sessionAbort }
  }

  /** 点击切换：空闲→开始录音；录音中→停止并转写；转写中不可点。 */
  function toggle() {
    if (status.value === 'recording') {
      stopAndUpload()
    } else if (status.value === 'idle') {
      start()
    }
  }

  // 组件卸载时若还在录音/占用麦克风，静默释放
  onScopeDispose(sessionAbort)

  return { status, seconds, error, supported, toggle }
}
