import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'
import type { DriveItem } from '@/features/files/types'
import { normalizeHostingOrigin } from './hosting-utils'

// Scoped share tokens list every shared message ID, so they can be a few KB long.
const MAX_SHARE_TOKEN_LENGTH = 8192

export interface SharedBundleFile {
  id: number
  n: string
  s: number
  m: string
  p?: string
}

export interface PublicShareBundle {
  v: 1
  t: string
  c: string
  bt?: string
  r?: string
  d: number
  f: SharedBundleFile[]
}

export interface ShortSharePointer {
  c: string
  m: number
  bt?: string
  r?: string
}

export const SHARE_POST_TAG = '#fylune_share_v1'

const MAX_SHARE_TOKEN_CHARS = 32_768
const MAX_DECOMPRESSED_BYTES = 512 * 1024

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(token: string): Uint8Array {
  const clean = token.trim().replace(/-/g, '+').replace(/_/g, '/')
  const padLen = (4 - (clean.length % 4)) % 4
  const padded = `${clean}${'='.repeat(padLen)}`
  const binary = atob(padded)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

export function collectShareBundleFiles(
  allItems: DriveItem[],
  selectedItems: DriveItem[],
): SharedBundleFile[] {
  const collected: SharedBundleFile[] = []
  const seenMsgIds = new Set<number>()
  const visitedFolders = new Set<string>()

  const pushFile = (item: DriveItem, folderPrefix: string) => {
    if (!item.messageId || item.trashed || seenMsgIds.has(item.messageId)) return
    seenMsgIds.add(item.messageId)
    collected.push({
      id: item.messageId,
      n: item.name,
      s: Number.isFinite(item.sizeBytes) && item.sizeBytes >= 0 ? item.sizeBytes : 0,
      m: item.mimeType || 'application/octet-stream',
      ...(folderPrefix ? { p: folderPrefix } : {}),
    })
  }

  const walkFolder = (folder: DriveItem, prefix: string) => {
    if (visitedFolders.has(folder.id)) return
    visitedFolders.add(folder.id)

    const nextPrefix = prefix ? `${prefix}/${folder.name}` : folder.name
    const children = allItems.filter((c) => !c.trashed && c.parentId === folder.id)
    for (const child of children) {
      if (child.category === 'folder') {
        walkFolder(child, nextPrefix)
      } else {
        pushFile(child, nextPrefix)
      }
    }
  }

  for (const item of selectedItems) {
    if (item.trashed) continue
    if (item.category === 'folder') {
      walkFolder(item, '')
    } else {
      pushFile(item, '')
    }
  }

  return collected
}

export function defaultShareBundleTitle(selectedItems: DriveItem[]): string {
  if (selectedItems.length === 1 && selectedItems[0]) {
    return selectedItems[0].name
  }
  if (selectedItems.length > 1) {
    return `${selectedItems.length} Shared Items`
  }
  return 'Shared Files'
}

export function encodeShareBundle(bundle: PublicShareBundle): string {
  const jsonBytes = strToU8(JSON.stringify(bundle))
  const compressed = deflateSync(jsonBytes, { level: 9 })
  return toBase64Url(compressed)
}

export function buildPublicShareUrl(params: {
  bundle: PublicShareBundle
  baseUrl?: string | null
}): { url: string; token: string } {
  const origin = normalizeHostingOrigin(params.baseUrl)
  const token = encodeShareBundle(params.bundle)
  return {
    token,
    url: `${origin}/s/${token}`,
  }
}

export function encodeShortSharePointer(pointer: ShortSharePointer): string {
  const compact = {
    v: 2 as const,
    c: pointer.c,
    m: pointer.m,
    ...(pointer.bt ? { bt: pointer.bt } : {}),
    ...(pointer.r ? { r: pointer.r } : {}),
  }
  return `p-${toBase64Url(strToU8(JSON.stringify(compact)))}`
}

export function buildShortShareUrl(params: {
  pointer: ShortSharePointer
  baseUrl?: string | null
}): { url: string; token: string } {
  const origin = normalizeHostingOrigin(params.baseUrl)
  const token = encodeShortSharePointer(params.pointer)
  return {
    token,
    url: `${origin}/s/${token}`,
  }
}

export function decodeShortSharePointer(token: string): ShortSharePointer | null {
  if (!token || !token.startsWith('p-') || token.length > 2048) return null
  try {
    const raw = strFromU8(fromBase64Url(token.slice(2)))
    const parsed = JSON.parse(raw) as Partial<ShortSharePointer & { v?: number }>
    if (
      !parsed ||
      parsed.v !== 2 ||
      typeof parsed.c !== 'string' ||
      !/^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(parsed.c) ||
      typeof parsed.m !== 'number' ||
      !Number.isInteger(parsed.m) ||
      parsed.m <= 0
    ) {
      return null
    }
    const bt =
      typeof parsed.bt === 'string' &&
      (parsed.bt.startsWith('s1.') || parsed.bt.startsWith('b1.')) &&
      parsed.bt.length <= MAX_SHARE_TOKEN_LENGTH
        ? parsed.bt.trim()
        : undefined
    const r =
      typeof parsed.r === 'string' && /^https?:\/\//i.test(parsed.r.trim())
        ? parsed.r.trim().replace(/\/+$/, '')
        : undefined
    return {
      c: parsed.c,
      m: parsed.m,
      ...(bt ? { bt } : {}),
      ...(r ? { r } : {}),
    }
  } catch {
    return null
  }
}

export function decodeShareBundle(token: string): PublicShareBundle | null {
  if (!token || token.startsWith('p-') || token.length > MAX_SHARE_TOKEN_CHARS) return null
  try {
    const compressed = fromBase64Url(token)
    if (compressed.byteLength === 0) return null
    const inflated = inflateSync(compressed)
    if (inflated.byteLength > MAX_DECOMPRESSED_BYTES) return null

    const parsed = JSON.parse(strFromU8(inflated)) as Partial<PublicShareBundle>
    if (
      !parsed ||
      parsed.v !== 1 ||
      typeof parsed.c !== 'string' ||
      !/^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(parsed.c) ||
      !Array.isArray(parsed.f) ||
      parsed.f.length === 0
    ) {
      return null
    }

    const files: SharedBundleFile[] = []
    for (const entry of parsed.f) {
      if (
        !entry ||
        typeof entry.id !== 'number' ||
        !Number.isInteger(entry.id) ||
        entry.id <= 0 ||
        typeof entry.n !== 'string' ||
        !entry.n.trim() ||
        typeof entry.s !== 'number' ||
        !Number.isFinite(entry.s) ||
        entry.s < 0
      ) {
        return null
      }
      files.push({
        id: entry.id,
        n: entry.n,
        s: entry.s,
        m: typeof entry.m === 'string' && entry.m ? entry.m : 'application/octet-stream',
        ...(typeof entry.p === 'string' && entry.p.trim() ? { p: entry.p.trim() } : {}),
      })
    }

    const bt =
      typeof parsed.bt === 'string' &&
      (parsed.bt.startsWith('s1.') || parsed.bt.startsWith('b1.')) &&
      parsed.bt.length <= MAX_SHARE_TOKEN_LENGTH
        ? parsed.bt.trim()
        : undefined

    return {
      v: 1,
      t:
        typeof parsed.t === 'string' && parsed.t.trim()
          ? parsed.t.trim()
          : files.length === 1
            ? (files[0]?.n ?? 'Shared File')
            : `${files.length} Shared Files`,
      c: parsed.c,
      ...(bt ? { bt } : {}),
      ...(typeof parsed.r === 'string' && /^https?:\/\//i.test(parsed.r.trim())
        ? { r: parsed.r.trim().replace(/\/+$/, '') }
        : {}),
      d: typeof parsed.d === 'number' && Number.isFinite(parsed.d) ? parsed.d : Date.now(),
      f: files,
    }
  } catch {
    return null
  }
}

export function extractShareTokenFromLocation(loc?: Location): string | null {
  const target = loc ?? (typeof window !== 'undefined' ? window.location : null)
  if (!target) return null

  // 1. Clean path route: /s/<token>
  const pathMatch = /^\/s\/([A-Za-z0-9_-]{8,})\/?$/.exec(target.pathname)
  if (pathMatch?.[1]) return pathMatch[1]

  // 2. Hash route: #/s/<token>
  const hashMatch = /^#\/s\/([A-Za-z0-9_-]{8,})\/?$/.exec(target.hash)
  if (hashMatch?.[1]) return hashMatch[1]

  // 3. Query fallback: ?s=<token>
  try {
    const params = new URLSearchParams(target.search)
    const q = params.get('s')?.trim()
    if (q && /^[A-Za-z0-9_-]{8,}$/.test(q)) return q
  } catch {
    // Ignore malformed query string
  }

  return null
}

export function buildSharedFileCdnUrl(
  bundle: PublicShareBundle,
  file: SharedBundleFile,
  download = false,
): string {
  const origin = normalizeHostingOrigin(bundle.r)
  const base = `${origin}/cdn/${encodeURIComponent(bundle.c)}/${file.id}/${encodeURIComponent(file.n)}`
  const params = new URLSearchParams()
  if (download) params.set('download', '1')
  if (bundle.bt) params.set('bt', bundle.bt)
  const qs = params.toString()
  return qs ? `${base}?${qs}` : base
}
