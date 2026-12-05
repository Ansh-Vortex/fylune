export type AiWireProtocol = 'openai' | 'anthropic' | 'gemini'

export type AiGatewayId =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openrouter'
  | 'groq'
  | 'mistral'
  | 'deepseek'
  | 'xai'
  | 'ollama'
  | 'custom'

export interface AiGatewayPreset {
  id: AiGatewayId
  name: string
  tagline: string
  protocol: AiWireProtocol
  defaultBaseUrl: string
  defaultModel: string
  suggestedModels: string[]
  requiresApiKey: boolean
  isLocal?: boolean
  supportsVision: boolean
  supportsAudio: boolean
  supportsPdfNative: boolean
  docsUrl: string
  keyPlaceholder: string
}

export interface AiProviderProfile {
  baseUrl: string
  model: string
  apiKey: string
  protocol?: AiWireProtocol
  customHeaders?: string
}

export interface AiGatewaySettings {
  activeGateway: AiGatewayId
  profiles: Partial<Record<AiGatewayId, AiProviderProfile>>
  updatedAt: number
}

export const AI_GATEWAY_PRESETS: AiGatewayPreset[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    tagline: 'Official GPT-4o, GPT-4.1 & o-series API',
    protocol: 'openai',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o4-mini'],
    requiresApiKey: true,
    supportsVision: true,
    supportsAudio: true,
    supportsPdfNative: false,
    docsUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-proj-xxxxxxxxxxxxxxxxxxxxxxxx',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    tagline: 'Official Messages API (Text, Vision & PDF)',
    protocol: 'anthropic',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-haiku-latest',
    suggestedModels: [
      'claude-3-5-haiku-latest',
      'claude-3-7-sonnet-latest',
      'claude-sonnet-4-5',
    ],
    requiresApiKey: true,
    supportsVision: true,
    supportsAudio: false,
    supportsPdfNative: true,
    docsUrl: 'https://console.anthropic.com/settings/keys',
    keyPlaceholder: 'sk-ant-api03-xxxxxxxxxxxxxxxxxxxx',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    tagline: 'Official Gemini API (Text, Vision, Audio & PDF)',
    protocol: 'gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    requiresApiKey: true,
    supportsVision: true,
    supportsAudio: true,
    supportsPdfNative: true,
    docsUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    tagline: 'Unified gateway to 200+ free & frontier models',
    protocol: 'openai',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    suggestedModels: [
      'openai/gpt-4o-mini',
      'anthropic/claude-3.5-sonnet',
      'google/gemini-2.5-flash',
      'meta-llama/llama-3.3-70b-instruct:free',
    ],
    requiresApiKey: true,
    supportsVision: true,
    supportsAudio: false,
    supportsPdfNative: false,
    docsUrl: 'https://openrouter.ai/keys',
    keyPlaceholder: 'sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxxx',
  },
  {
    id: 'groq',
    name: 'Groq',
    tagline: 'Ultra-fast LPU inference + Whisper audio',
    protocol: 'openai',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    suggestedModels: [
      'llama-3.3-70b-versatile',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'llama-3.1-8b-instant',
    ],
    requiresApiKey: true,
    supportsVision: true,
    supportsAudio: true,
    supportsPdfNative: false,
    docsUrl: 'https://console.groq.com/keys',
    keyPlaceholder: 'gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    tagline: 'Official Mistral & Pixtral multimodal gateway',
    protocol: 'openai',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    suggestedModels: ['mistral-small-latest', 'mistral-large-latest', 'pixtral-large-latest'],
    requiresApiKey: true,
    supportsVision: true,
    supportsAudio: false,
    supportsPdfNative: false,
    docsUrl: 'https://console.mistral.ai/api-keys',
    keyPlaceholder: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    tagline: 'Official DeepSeek V3 & R1 reasoning API',
    protocol: 'openai',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    requiresApiKey: true,
    supportsVision: false,
    supportsAudio: false,
    supportsPdfNative: false,
    docsUrl: 'https://platform.deepseek.com/api_keys',
    keyPlaceholder: 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    tagline: 'Official xAI Grok API gateway',
    protocol: 'openai',
    defaultBaseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    suggestedModels: ['grok-3-mini', 'grok-3', 'grok-2-vision-1212'],
    requiresApiKey: true,
    supportsVision: true,
    supportsAudio: false,
    supportsPdfNative: false,
    docsUrl: 'https://console.x.ai/',
    keyPlaceholder: 'xai-xxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  },
  {
    id: 'ollama',
    name: 'Ollama (Local)',
    tagline: 'Run Llama, Qwen, Gemma & LLaVA offline on your machine',
    protocol: 'openai',
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    suggestedModels: ['llama3.2', 'qwen2.5:7b', 'gemma3', 'llava'],
    requiresApiKey: false,
    isLocal: true,
    supportsVision: true,
    supportsAudio: false,
    supportsPdfNative: false,
    docsUrl: 'https://ollama.com/download',
    keyPlaceholder: 'Optional (leave blank for local Ollama)',
  },
  {
    id: 'custom',
    name: 'Custom / 3rd-Party Gateway',
    tagline: 'LM Studio, vLLM, LiteLLM, Together, Cloudflare AI Gateway, or any compatible URL',
    protocol: 'openai',
    defaultBaseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    suggestedModels: [],
    requiresApiKey: false,
    supportsVision: true,
    supportsAudio: false,
    supportsPdfNative: false,
    docsUrl: 'https://platform.openai.com/docs/api-reference',
    keyPlaceholder: 'Optional API key / Bearer token',
  },
]

const PRESET_MAP = new Map<AiGatewayId, AiGatewayPreset>(
  AI_GATEWAY_PRESETS.map((preset) => [preset.id, preset]),
)

export function getGatewayPreset(id: AiGatewayId): AiGatewayPreset {
  return PRESET_MAP.get(id) ?? AI_GATEWAY_PRESETS[0]!
}

export function createDefaultAiSettings(): AiGatewaySettings {
  return {
    activeGateway: 'openai',
    profiles: {},
    updatedAt: 0,
  }
}

export function resolveActiveProviderConfig(
  settings: AiGatewaySettings | null | undefined,
  gatewayOverride?: AiGatewayId,
): {
  gatewayId: AiGatewayId
  preset: AiGatewayPreset
  baseUrl: string
  model: string
  apiKey: string
  protocol: AiWireProtocol
  customHeaders: string
  ready: boolean
} {
  const gatewayId = gatewayOverride ?? settings?.activeGateway ?? 'openai'
  const preset = getGatewayPreset(gatewayId)
  const profile = settings?.profiles?.[gatewayId]

  const baseUrl = normalizeGatewayBaseUrl(profile?.baseUrl || preset.defaultBaseUrl)
  const model = (profile?.model || preset.defaultModel).trim()
  const apiKey = (profile?.apiKey ?? '').trim()
  const protocol: AiWireProtocol =
    gatewayId === 'custom' && profile?.protocol ? profile.protocol : preset.protocol
  const customHeaders = (profile?.customHeaders ?? '').trim()
  const ready = Boolean(baseUrl && model && (!preset.requiresApiKey || apiKey.length > 0))

  return {
    gatewayId,
    preset,
    baseUrl,
    model,
    apiKey,
    protocol,
    customHeaders,
    ready,
  }
}

export function normalizeGatewayBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  return trimmed
}

export function validateGatewayBaseUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  const clean = normalizeGatewayBaseUrl(rawUrl)
  if (!clean) {
    return { ok: false, error: 'Base URL is required.' }
  }
  try {
    const parsed = new URL(clean)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'Base URL must use https:// or http://.' }
    }
    return { ok: true, url: clean }
  } catch {
    return { ok: false, error: 'Enter a valid URL (e.g. https://api.openai.com/v1).' }
  }
}

export function parseCustomHeadersJson(
  rawJson?: string,
): { ok: true; headers: Record<string, string> } | { ok: false; error: string } {
  const trimmed = rawJson?.trim() ?? ''
  if (!trimmed) return { ok: true, headers: {} }
  try {
    const parsed = JSON.parse(trimmed) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Custom headers must be a flat JSON object of key/value strings.' }
    }
    const headers: Record<string, string> = {}
    for (const [k, v] of Object.entries(parsed)) {
      const cleanKey = k.trim()
      if (!cleanKey) continue
      if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') {
        return { ok: false, error: `Header "${cleanKey}" must have a string/primitive value.` }
      }
      headers[cleanKey] = String(v)
    }
    return { ok: true, headers }
  } catch {
    return { ok: false, error: 'Custom headers must be valid JSON (e.g. {"x-title":"Fylune"}).' }
  }
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.byteLength; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export interface AiCompletionRequest {
  prompt: string
  systemPrompt?: string
  attachment?: {
    fileName: string
    mimeType: string
    bytes: Uint8Array
  }
  maxTokens?: number
  temperature?: number
  signal?: AbortSignal
}

export interface AiCompletionResponse {
  text: string
  model: string
  gatewayId: AiGatewayId
  latencyMs: number
}

function extractApiErrorMessage(payload: unknown, fallbackStatus: number): string {
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    if (obj.error && typeof obj.error === 'object') {
      const errObj = obj.error as Record<string, unknown>
      if (typeof errObj.message === 'string' && errObj.message.trim()) {
        return errObj.message.trim()
      }
    }
    if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim()
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim()
  }
  return `AI gateway returned HTTP ${fallbackStatus}.`
}

function buildEndpointUrl(baseUrl: string, suffix: string): string {
  const cleanBase = normalizeGatewayBaseUrl(baseUrl)
  const cleanSuffix = suffix.startsWith('/') ? suffix : `/${suffix}`
  // Prevent double /v1 or /v1beta if user omitted or included it
  if (cleanBase.endsWith('/v1') && cleanSuffix.startsWith('/v1/')) {
    return `${cleanBase}${cleanSuffix.slice(3)}`
  }
  return `${cleanBase}${cleanSuffix}`
}

async function runOpenAiCompletion(
  cfg: ReturnType<typeof resolveActiveProviderConfig>,
  extraHeaders: Record<string, string>,
  req: AiCompletionRequest,
): Promise<string> {
  // Audio transcription path for OpenAI / Groq compatible /audio/transcriptions when attachment is audio
  if (
    req.attachment &&
    req.attachment.mimeType.startsWith('audio/') &&
    (cfg.gatewayId === 'openai' || cfg.gatewayId === 'groq')
  ) {
    const whisperModel = cfg.gatewayId === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1'
    const form = new FormData()
    form.append(
      'file',
      new File([new Uint8Array(req.attachment.bytes)], req.attachment.fileName, {
        type: req.attachment.mimeType,
      }),
    )
    form.append('model', whisperModel)

    const headers: Record<string, string> = { ...extraHeaders }
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`

    const audioRes = await fetch(buildEndpointUrl(cfg.baseUrl, '/audio/transcriptions'), {
      method: 'POST',
      headers,
      body: form,
      signal: req.signal,
    })
    const audioJson = (await audioRes.json().catch(() => null)) as { text?: string } | null
    if (!audioRes.ok || !audioJson?.text) {
      throw new Error(extractApiErrorMessage(audioJson, audioRes.status))
    }
    // If prompt asks to summarize/analyze transcript, chain transcript cleanly into chat completion
    const transcriptText = audioJson.text.trim()
    if (req.prompt.toLowerCase().includes('transcribe only')) {
      return transcriptText
    }
    return runOpenAiCompletion(cfg, extraHeaders, {
      ...req,
      attachment: undefined,
      prompt: `${req.prompt}\n\n--- Audio Transcript (${req.attachment.fileName}) ---\n${transcriptText}`,
    })
  }

  const messages: Array<{ role: string; content: unknown }> = []
  if (req.systemPrompt) {
    messages.push({ role: 'system', content: req.systemPrompt })
  }

  if (req.attachment) {
    const mime = req.attachment.mimeType.toLowerCase()
    if (mime.startsWith('image/')) {
      if (!cfg.preset.supportsVision && cfg.gatewayId !== 'custom') {
        throw new Error(`${cfg.preset.name} (${cfg.model}) does not support image vision inputs.`)
      }
      const b64 = uint8ToBase64(req.attachment.bytes)
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: req.prompt },
          { type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } },
        ],
      })
    } else if (mime.startsWith('text/') || mime.includes('json') || mime.includes('xml') || mime.includes('javascript') || mime.includes('typescript')) {
      const textSnippet = new TextDecoder().decode(req.attachment.bytes.subarray(0, 180_000))
      messages.push({
        role: 'user',
        content: `${req.prompt}\n\n--- File: ${req.attachment.fileName} ---\n${textSnippet}`,
      })
    } else {
      throw new Error(
        `File format (${mime || req.attachment.fileName}) is not directly supported by ${cfg.preset.name} over OpenAI Chat Completions. Use Google Gemini for Audio/Video/PDF or OpenAI/Groq for Audio.`,
      )
    }
  } else {
    messages.push({ role: 'user', content: req.prompt })
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  }
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`
  if (cfg.gatewayId === 'openrouter') {
    headers['X-Title'] = 'Fylune'
  }

  const res = await fetch(buildEndpointUrl(cfg.baseUrl, '/chat/completions'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.model,
      messages,
      temperature: req.temperature ?? 0.3,
      ...(req.maxTokens ? { max_tokens: req.maxTokens } : {}),
    }),
    signal: req.signal,
  })

  const payload = (await res.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>
  } | null
  if (!res.ok || !payload) {
    throw new Error(extractApiErrorMessage(payload, res.status))
  }

  const content = payload.choices?.[0]?.message?.content
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    const joined = content.map((part) => part.text ?? '').join('\n').trim()
    if (joined) return joined
  }
  throw new Error('Gateway returned an empty completion.')
}

async function runAnthropicCompletion(
  cfg: ReturnType<typeof resolveActiveProviderConfig>,
  extraHeaders: Record<string, string>,
  req: AiCompletionRequest,
): Promise<string> {
  const parts: Array<Record<string, unknown>> = []

  if (req.attachment) {
    const mime = req.attachment.mimeType.toLowerCase()
    if (mime.startsWith('image/')) {
      parts.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: mime === 'image/jpg' ? 'image/jpeg' : mime,
          data: uint8ToBase64(req.attachment.bytes),
        },
      })
      parts.push({ type: 'text', text: req.prompt })
    } else if (mime === 'application/pdf') {
      parts.push({
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: uint8ToBase64(req.attachment.bytes),
        },
      })
      parts.push({ type: 'text', text: req.prompt })
    } else if (mime.startsWith('text/') || mime.includes('json') || mime.includes('xml') || mime.includes('javascript') || mime.includes('typescript')) {
      const textSnippet = new TextDecoder().decode(req.attachment.bytes.subarray(0, 180_000))
      parts.push({
        type: 'text',
        text: `${req.prompt}\n\n--- File: ${req.attachment.fileName} ---\n${textSnippet}`,
      })
    } else {
      throw new Error(`Anthropic Messages API supports Text, Images, and PDFs (received ${mime}).`)
    }
  } else {
    parts.push({ type: 'text', text: req.prompt })
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
    ...extraHeaders,
  }
  if (cfg.apiKey) headers['x-api-key'] = cfg.apiKey

  const res = await fetch(buildEndpointUrl(cfg.baseUrl, '/messages'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: req.maxTokens ?? 1024,
      ...(req.systemPrompt ? { system: req.systemPrompt } : {}),
      messages: [{ role: 'user', content: parts }],
    }),
    signal: req.signal,
  })

  const payload = (await res.json().catch(() => null)) as {
    content?: Array<{ type?: string; text?: string }>
  } | null
  if (!res.ok || !payload) {
    throw new Error(extractApiErrorMessage(payload, res.status))
  }

  const text = (payload.content ?? [])
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text ?? '')
    .join('\n')
    .trim()
  if (!text) throw new Error('Anthropic returned an empty response.')
  return text
}

async function runGeminiCompletion(
  cfg: ReturnType<typeof resolveActiveProviderConfig>,
  extraHeaders: Record<string, string>,
  req: AiCompletionRequest,
): Promise<string> {
  const parts: Array<Record<string, unknown>> = [{ text: req.prompt }]

  if (req.attachment) {
    const mime = req.attachment.mimeType.toLowerCase()
    if (
      mime.startsWith('text/') ||
      mime.includes('json') ||
      mime.includes('xml') ||
      mime.includes('javascript') ||
      mime.includes('typescript')
    ) {
      const textSnippet = new TextDecoder().decode(req.attachment.bytes.subarray(0, 180_000))
      parts[0] = {
        text: `${req.prompt}\n\n--- File: ${req.attachment.fileName} ---\n${textSnippet}`,
      }
    } else if (
      mime.startsWith('image/') ||
      mime.startsWith('audio/') ||
      mime.startsWith('video/') ||
      mime === 'application/pdf'
    ) {
      if (req.attachment.bytes.byteLength > 15 * 1024 * 1024) {
        throw new Error('Inline Gemini binary analysis is capped at 15 MB per file in browser.')
      }
      parts.push({
        inlineData: {
          mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
          data: uint8ToBase64(req.attachment.bytes),
        },
      })
    } else {
      throw new Error(`Unsupported binary type "${mime}" for inline Gemini analysis.`)
    }
  }

  const cleanModel = cfg.model.replace(/^models\//, '')
  const url = `${buildEndpointUrl(cfg.baseUrl, `/models/${encodeURIComponent(cleanModel)}:generateContent`)}?key=${encodeURIComponent(cfg.apiKey)}`

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify({
      ...(req.systemPrompt
        ? { systemInstruction: { parts: [{ text: req.systemPrompt }] } }
        : {}),
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: req.temperature ?? 0.3,
        ...(req.maxTokens ? { maxOutputTokens: req.maxTokens } : {}),
      },
    }),
    signal: req.signal,
  })

  const payload = (await res.json().catch(() => null)) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  } | null
  if (!res.ok || !payload) {
    throw new Error(extractApiErrorMessage(payload, res.status))
  }

  const text = (payload.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('\n')
    .trim()
  if (!text) throw new Error('Gemini returned an empty response.')
  return text
}

export async function runAiCompletion(
  settings: AiGatewaySettings | null | undefined,
  req: AiCompletionRequest,
  gatewayOverride?: AiGatewayId,
): Promise<AiCompletionResponse> {
  const cfg = resolveActiveProviderConfig(settings, gatewayOverride)
  const urlCheck = validateGatewayBaseUrl(cfg.baseUrl)
  if (!urlCheck.ok) {
    throw new Error(urlCheck.error)
  }
  if (!cfg.model) {
    throw new Error('Select or enter a Model ID first.')
  }
  if (cfg.preset.requiresApiKey && !cfg.apiKey) {
    throw new Error(`Enter an API key for ${cfg.preset.name} in Settings -> BYOK AI Gateways.`)
  }
  const hdrCheck = parseCustomHeadersJson(cfg.customHeaders)
  if (!hdrCheck.ok) {
    throw new Error(hdrCheck.error)
  }

  const startedAt = performance.now()
  let text: string
  try {
    if (cfg.protocol === 'anthropic') {
      text = await runAnthropicCompletion(cfg, hdrCheck.headers, req)
    } else if (cfg.protocol === 'gemini') {
      text = await runGeminiCompletion(cfg, hdrCheck.headers, req)
    } else {
      text = await runOpenAiCompletion(cfg, hdrCheck.headers, req)
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    const msg = err instanceof Error ? err.message : 'Unable to reach AI gateway.'
    if (msg.toLowerCase().includes('failed to fetch') && cfg.gatewayId === 'ollama') {
      throw new Error(
        `Could not connect to Ollama at ${cfg.baseUrl}. Ensure Ollama is running and start it with OLLAMA_ORIGINS="*" when connecting from a browser.`,
        { cause: err },
      )
    }
    throw new Error(msg, { cause: err })
  }

  return {
    text,
    model: cfg.model,
    gatewayId: cfg.gatewayId,
    latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
  }
}

export async function fetchGatewayModels(
  settings: AiGatewaySettings | null | undefined,
  gatewayOverride?: AiGatewayId,
): Promise<string[]> {
  const cfg = resolveActiveProviderConfig(settings, gatewayOverride)
  const urlCheck = validateGatewayBaseUrl(cfg.baseUrl)
  if (!urlCheck.ok) {
    throw new Error(urlCheck.error)
  }
  const hdrCheck = parseCustomHeadersJson(cfg.customHeaders)
  if (!hdrCheck.ok) {
    throw new Error(hdrCheck.error)
  }

  // Ollama exposes /api/tags at root origin alongside /v1/models
  if (cfg.gatewayId === 'ollama') {
    const rootOrigin = cfg.baseUrl.replace(/\/v1\/?$/, '')
    const res = await fetch(`${rootOrigin}/api/tags`, { headers: hdrCheck.headers })
    if (res.ok) {
      const data = (await res.json()) as { models?: Array<{ name?: string }> }
      const list = (data.models ?? [])
        .map((m) => m.name?.trim() ?? '')
        .filter(Boolean)
      if (list.length > 0) return list
    }
  }

  if (cfg.protocol === 'gemini') {
    if (!cfg.apiKey) throw new Error('Enter your Google Gemini API key to list models.')
    const res = await fetch(
      `${buildEndpointUrl(cfg.baseUrl, '/models')}?key=${encodeURIComponent(cfg.apiKey)}`,
      { headers: hdrCheck.headers },
    )
    const data = (await res.json().catch(() => null)) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>
    } | null
    if (!res.ok || !data) throw new Error(extractApiErrorMessage(data, res.status))
    return (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter(Boolean)
      .slice(0, 40)
  }

  if (cfg.protocol === 'anthropic') {
    const headers: Record<string, string> = {
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
      ...hdrCheck.headers,
    }
    if (cfg.apiKey) headers['x-api-key'] = cfg.apiKey
    const res = await fetch(buildEndpointUrl(cfg.baseUrl, '/models'), { headers })
    const data = (await res.json().catch(() => null)) as {
      data?: Array<{ id?: string }>
    } | null
    if (!res.ok || !data) throw new Error(extractApiErrorMessage(data, res.status))
    return (data.data ?? []).map((m) => m.id?.trim() ?? '').filter(Boolean).slice(0, 40)
  }

  const headers: Record<string, string> = { ...hdrCheck.headers }
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`
  const res = await fetch(buildEndpointUrl(cfg.baseUrl, '/models'), { headers })
  const data = (await res.json().catch(() => null)) as {
    data?: Array<{ id?: string }>
  } | null
  if (!res.ok || !data) throw new Error(extractApiErrorMessage(data, res.status))
  return (data.data ?? [])
    .map((m) => m.id?.trim() ?? '')
    .filter(Boolean)
    .slice(0, 60)
}

export async function testAiGatewayConnection(
  settings: AiGatewaySettings | null | undefined,
  gatewayOverride?: AiGatewayId,
): Promise<AiCompletionResponse> {
  return runAiCompletion(
    settings,
    {
      prompt: 'Reply with strictly: OK',
      temperature: 0,
      maxTokens: 16,
    },
    gatewayOverride,
  )
}

export function sanitizeSuggestedFileName(rawOutput: string, originalFileName: string): string {
  const dotIdx = originalFileName.lastIndexOf('.')
  const ext = dotIdx > 0 ? originalFileName.slice(dotIdx) : ''
  const cleanedLine =
    rawOutput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find(Boolean) ?? ''
  const withoutQuotes = cleanedLine.replace(/^[`"'*\s]+|[`"'*\s.]+$/g, '')
  const stemOnly = ext && withoutQuotes.toLowerCase().endsWith(ext.toLowerCase())
    ? withoutQuotes.slice(0, -ext.length)
    : withoutQuotes.replace(/\.[a-z0-9]{1,8}$/i, '')

  const normalizedStem = stemOnly
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)

  if (!normalizedStem) return originalFileName
  return `${normalizedStem}${ext}`
}
