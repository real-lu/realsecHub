/**
 * 全站唯一的语音转写（ASR）出口，与 llm.ts 平级——语音是独立模态。
 * 换服务商只改这里 + 环境变量。
 *
 * 环境变量：
 *   ASR_BASE_URL  默认 https://open.bigmodel.cn/api/paas/v4（与智谱 LLM 同平台）
 *   ASR_MODEL     默认 glm-asr-2512
 *   ASR_API_KEY   默认回落 LLM_API_KEY（同平台同 key，零配置可用）
 */

const BASE_URL = process.env.ASR_BASE_URL ?? 'https://open.bigmodel.cn/api/paas/v4'
const MODEL = process.env.ASR_MODEL ?? 'glm-asr-2512'
const API_KEY = process.env.ASR_API_KEY ?? process.env.LLM_API_KEY ?? 'ollama'

/**
 * 上传音频文件做语音转文字（智谱 glm-asr，仅 .wav/.mp3，≤30 秒，≤25MB）。
 * 返回转写文本，可能为空串（无声/未识别）。
 */
export async function asrTranscribe(file: Blob, filename: string): Promise<string> {
  const form = new FormData()
  form.append('model', MODEL)
  form.append('file', file, filename)

  const res = await fetch(`${BASE_URL}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form
  })
  if (!res.ok) {
    throw new Error(`语音接口错误 ${res.status}：${await res.text()}`)
  }
  const json = (await res.json()) as { text?: string }
  return json.text ?? ''
}
