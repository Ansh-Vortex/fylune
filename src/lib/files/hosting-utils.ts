import type { DriveItem } from '@/features/files/types'
import type { PublicShareBundle, ShortSharePointer } from '@/lib/files/share-bundle'
import type { StorageTarget } from '@/lib/storage/idb-vault'

export const DEFAULT_HOSTING_MAX_BYTES = 20 * 1024 * 1024 // 20 MB Bot API default
export const INLINE_DATA_URI_MAX_BYTES = 2 * 1024 * 1024 // 2 MB practical embed limit

export interface HostingLinks {
  origin: string
  canUseCdnRelay: boolean
  chatId: string | null
  rawInlineUrl: string | null
  rawDownloadUrl: string | null
  appOpenUrl: string
  appDownloadUrl: string
  telegramLink: string | null
}

export interface RelayHealthStatus {
  checked: boolean
  reachable: boolean
  configured: boolean
  serverConfigured?: boolean
  hasSealSecret?: boolean
  maxBytes: number
  hasCustomBotApi: boolean
  botUsername?: string | null
  canAccessChat?: boolean | null
  chatAccessError?: string | null
  error?: string
}

export interface VerifyBotTokenResult {
  ok: boolean
  bot: {
    id: number
    username: string | null
    firstName: string
  }
  canAccessChat: boolean | null
  chatAccessError: string | null
  hasSealSecret?: boolean
  apiKey?: string
  /** One sealed token per requested share scope, each opening only its own message IDs. */
  shareTokens?: string[]
}

export function normalizeHostingOrigin(baseUrl?: string | null): string {
  const trimmed = baseUrl?.trim().replace(/\/+$/, '')
  if (trimmed && /^https?:\/\//i.test(trimmed)) {
    return trimmed
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin
  }
  return ''
}

export function buildHostingLinks(params: {
  item: DriveItem
  target: StorageTarget | null
  baseUrl?: string | null
  sealedBotToken?: string | null
}): HostingLinks {
  const { item, target, baseUrl, sealedBotToken } = params
  const origin = normalizeHostingOrigin(baseUrl)
  const chatId = target && target.peerId !== 'me' ? String(target.peerId) : null
  const canUseCdnRelay = Boolean(item.messageId && chatId)
  const encodedName = encodeURIComponent(item.name)
  const btQuery = sealedBotToken ? `bt=${encodeURIComponent(sealedBotToken)}` : ''

  const rawBaseUrl =
    canUseCdnRelay && chatId && item.messageId
      ? `${origin}/cdn/${encodeURIComponent(chatId)}/${item.messageId}/${encodedName}`
      : null
  const rawInlineUrl = rawBaseUrl ? (btQuery ? `${rawBaseUrl}?${btQuery}` : rawBaseUrl) : null
  const rawDownloadUrl = rawBaseUrl
    ? btQuery
      ? `${rawBaseUrl}?download=1&${btQuery}`
      : `${rawBaseUrl}?download=1`
    : null

  return {
    origin,
    canUseCdnRelay,
    chatId,
    rawInlineUrl,
    rawDownloadUrl,
    appOpenUrl: `${origin}/#open=${encodeURIComponent(item.id)}`,
    appDownloadUrl: `${origin}/#dl=${encodeURIComponent(item.id)}`,
    telegramLink: item.telegramLink ?? null,
  }
}

export async function checkHostingRelayHealth(
  baseUrl?: string | null,
  botTokenOrSealed?: string | null,
  checkChatId?: string | null,
): Promise<RelayHealthStatus> {
  const origin = normalizeHostingOrigin(baseUrl)
  if (!origin) {
    return {
      checked: true,
      reachable: false,
      configured: false,
      maxBytes: DEFAULT_HOSTING_MAX_BYTES,
      hasCustomBotApi: false,
      error: 'No origin URL available.',
    }
  }

  try {
    const cleanToken = botTokenOrSealed?.trim() ?? ''
    const isSealed = cleanToken.startsWith('s1.') || cleanToken.startsWith('b1.')
    const params = new URLSearchParams({ health: '1' })
    if (isSealed) params.set('bt', cleanToken)
    if (checkChatId && checkChatId !== 'me') params.set('check_chat_id', checkChatId)
    const endpoint = `${origin}/api/raw?${params.toString()}`

    const res = await fetch(endpoint, {
      cache: 'no-store',
      headers: !isSealed && cleanToken ? { 'X-Fylune-Bot-Token': cleanToken } : undefined,
    })
    const contentType = res.headers.get('content-type') ?? ''
    if (!res.ok || !contentType.toLowerCase().includes('application/json')) {
      return {
        checked: true,
        reachable: false,
        configured: false,
        maxBytes: DEFAULT_HOSTING_MAX_BYTES,
        hasCustomBotApi: false,
        error:
          'Hosting endpoint /api/raw is not running on this origin (expected when using local Vite static preview or static-only hosting).',
      }
    }

    const payload = (await res.json()) as {
      ok?: boolean
      configured?: boolean
      serverConfigured?: boolean
      hasSealSecret?: boolean
      maxBytes?: number
      hasCustomBotApi?: boolean
      botUsername?: string | null
      canAccessChat?: boolean | null
      chatAccessError?: string | null
    }
    return {
      checked: true,
      reachable: true,
      configured: Boolean(payload.configured ?? payload.ok),
      serverConfigured: Boolean(payload.serverConfigured),
      hasSealSecret: Boolean(payload.hasSealSecret),
      maxBytes:
        typeof payload.maxBytes === 'number' && payload.maxBytes > 0
          ? payload.maxBytes
          : DEFAULT_HOSTING_MAX_BYTES,
      hasCustomBotApi: Boolean(payload.hasCustomBotApi),
      botUsername: payload.botUsername ?? null,
      canAccessChat: payload.canAccessChat ?? null,
      chatAccessError: payload.chatAccessError ?? null,
    }
  } catch (err) {
    return {
      checked: true,
      reachable: false,
      configured: false,
      maxBytes: DEFAULT_HOSTING_MAX_BYTES,
      hasCustomBotApi: false,
      error: err instanceof Error ? err.message : 'Unable to reach /api/raw',
    }
  }
}

export async function verifyAndSealBotToken(params: {
  botToken: string
  checkChatId?: string | null
  mintApiKey?: boolean
  shareScopes?: number[][]
  baseUrl?: string | null
}): Promise<VerifyBotTokenResult> {
  const origin = normalizeHostingOrigin(params.baseUrl)
  if (!origin) {
    throw new Error('No hosting relay URL is available.')
  }

  const res = await fetch(`${origin}/api/raw`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      botToken: params.botToken.trim(),
      ...(params.checkChatId ? { checkChatId: params.checkChatId } : {}),
      ...(params.mintApiKey ? { mintApiKey: true } : {}),
      ...(params.shareScopes ? { shareScopes: params.shareScopes } : {}),
    }),
  })

  const payload = (await res.json().catch(() => null)) as
    | (VerifyBotTokenResult & { error?: string })
    | null

  if (!res.ok || !payload?.ok) {
    throw new Error(payload?.error || `Relay verification failed (HTTP ${res.status}).`)
  }
  return payload
}

/**
 * Mints one sealed share token per scope. Each token opens only the listed message IDs in
 * `chatId`, so a shared link never exposes the rest of the storage channel.
 */
export async function mintScopedShareTokens(params: {
  botToken: string
  chatId: string
  scopes: number[][]
  baseUrl?: string | null
}): Promise<string[]> {
  const res = await verifyAndSealBotToken({
    botToken: params.botToken,
    checkChatId: params.chatId,
    shareScopes: params.scopes,
    baseUrl: params.baseUrl,
  })
  const tokens = res.shareTokens ?? []
  if (tokens.length !== params.scopes.length) {
    throw new Error('Relay did not return scoped share tokens.')
  }
  return tokens
}

export async function fetchPublishedShareBundle(
  pointer: ShortSharePointer,
  signal?: AbortSignal,
): Promise<PublicShareBundle> {
  const origin = normalizeHostingOrigin(pointer.r)
  const params = new URLSearchParams({
    share: '1',
    chat_id: pointer.c,
    msg_id: String(pointer.m),
  })
  if (pointer.bt) params.set('bt', pointer.bt)

  const res = await fetch(`${origin}/api/raw?${params.toString()}`, {
    cache: 'no-store',
    signal,
  })
  const payload = (await res.json().catch(() => null)) as
    | { ok?: boolean; bundle?: PublicShareBundle; bt?: string; error?: string }
    | null

  if (!res.ok || !payload?.ok || !payload.bundle) {
    throw new Error(payload?.error || `Unable to load shared bundle (HTTP ${res.status}).`)
  }

  // Scoped pointers get a fresh token covering only the bundle's files; legacy pointers reuse theirs.
  const fileToken = typeof payload.bt === 'string' && payload.bt ? payload.bt : pointer.bt
  return {
    ...payload.bundle,
    ...(fileToken ? { bt: fileToken } : {}),
    ...(pointer.r ? { r: pointer.r } : {}),
  }
}

export function bytesToDataUri(bytes: Uint8Array, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Failed to encode data URI'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'))
    reader.readAsDataURL(
      new Blob([new Uint8Array(bytes)], { type: mimeType || 'application/octet-stream' }),
    )
  })
}
