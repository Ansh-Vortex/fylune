import type { DriveItem } from '@/features/files/types'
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
  maxBytes: number
  hasCustomBotApi: boolean
  error?: string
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
}): HostingLinks {
  const { item, target, baseUrl } = params
  const origin = normalizeHostingOrigin(baseUrl)
  const chatId = target && target.peerId !== 'me' ? String(target.peerId) : null
  const canUseCdnRelay = Boolean(item.messageId && chatId)
  const encodedName = encodeURIComponent(item.name)

  const rawInlineUrl =
    canUseCdnRelay && chatId && item.messageId
      ? `${origin}/cdn/${encodeURIComponent(chatId)}/${item.messageId}/${encodedName}`
      : null
  const rawDownloadUrl = rawInlineUrl ? `${rawInlineUrl}?download=1` : null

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
    const res = await fetch(`${origin}/api/raw?health=1`, {
      cache: 'no-store',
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
      maxBytes?: number
      hasCustomBotApi?: boolean
    }
    return {
      checked: true,
      reachable: true,
      configured: Boolean(payload.configured ?? payload.ok),
      maxBytes:
        typeof payload.maxBytes === 'number' && payload.maxBytes > 0
          ? payload.maxBytes
          : DEFAULT_HOSTING_MAX_BYTES,
      hasCustomBotApi: Boolean(payload.hasCustomBotApi),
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
