/**
 * Optional zero-database Vercel Serverless CDN relay for direct media & file links.
 * Serves raw bytes at `/cdn/:chatId/:msgId/:fileName` with HTTP 200 / 206 Range streaming:
 * - Safe binary media (PNG/JPG/WEBP/GIF/AVIF, Video, Audio, PDF, plain text) serves `inline` unless `?download=1`.
 * - Scriptable/active formats (SVG, HTML, JS, XML) and binary installers always force `attachment` + `CSP: sandbox`.
 * - `?health=1` returns relay readiness status without revealing tokens or IDs.
 *
 * Requires `TELEGRAM_BOT_TOKEN` in Vercel Environment Variables (or `.env.local` locally) and
 * adding your bot as Administrator of your storage channel/group.
 * Optional: `TELEGRAM_CACHE_CHAT_ID`, `TELEGRAM_BOT_API_URL`, `TELEGRAM_ALLOWED_CHAT_IDS`.
 */

declare const process:
  | {
      env: Record<string, string | undefined>
    }
  | undefined

const DEFAULT_BOT_API_BASE = 'https://api.telegram.org'
const OFFICIAL_BOT_MAX_BYTES = 20 * 1024 * 1024
const OFFICIAL_BOT_UPLOAD_MAX_BYTES = 50 * 1024 * 1024
const SELF_HOSTED_BOT_MAX_BYTES = 2 * 1024 * 1024 * 1024
const BOT_TOKEN_RE = /^\d{5,}:[A-Za-z0-9_-]{20,}$/
const CHAT_ID_RE = /^(-?\d+|@[a-zA-Z0-9_]{5,})$/
const API_KEY_PREFIX = 'fylune_k1.'

interface TgFileMeta {
  file_id: string
  file_size?: number
  file_name?: string
  mime_type?: string
}

interface TgMessagePayload {
  message_id: number
  text?: string
  caption?: string
  document?: TgFileMeta
  video?: TgFileMeta
  audio?: TgFileMeta
  animation?: TgFileMeta
  voice?: TgFileMeta
  video_note?: TgFileMeta
  sticker?: TgFileMeta
  photo?: TgFileMeta[]
}

interface TgApiResult<T> {
  ok: boolean
  description?: string
  error_code?: number
  result?: T
}

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  json: 'application/json; charset=utf-8',
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  zip: 'application/zip',
  gz: 'application/gzip',
  exe: 'application/vnd.microsoft.portable-executable',
  msi: 'application/x-msi',
  apk: 'application/vnd.android.package-archive',
  dmg: 'application/x-apple-diskimage',
}

const SAFE_INLINE_EXACT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'application/pdf',
  'text/plain',
])

function isSafeInlineMime(contentType: string): boolean {
  const baseMime = (contentType.split(';')[0] ?? '').trim().toLowerCase()
  if (SAFE_INLINE_EXACT_MIMES.has(baseMime)) return true
  return baseMime.startsWith('video/') || baseMime.startsWith('audio/')
}

function getEnv(key: string): string {
  return (typeof process !== 'undefined' ? process.env[key] : undefined)?.trim() ?? ''
}

function corsHeaders(extra?: Record<string, string>): Headers {
  const headers = new Headers({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Range, Authorization, X-Fylune-Bot-Token, X-Fylune-Api-Key, X-File-Name',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Disposition',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox; default-src 'none'",
    'X-Robots-Tag': 'noindex, nofollow',
  })
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      headers.set(k, v)
    }
  }
  return headers
}

function jsonResponse(status: number, body: Record<string, unknown>, isHead = false): Response {
  return new Response(isHead ? null : JSON.stringify(body), {
    status,
    headers: corsHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }),
  })
}

function inferMimeType(reportedMime: string | undefined, fileName: string, filePath?: string): string {
  const probe = fileName || filePath || ''
  const dot = probe.lastIndexOf('.')
  const extMime =
    dot > 0 && dot < probe.length - 1
      ? MIME_BY_EXT[probe.slice(dot + 1).toLowerCase()]
      : undefined

  // Prefer extension MIME if Telegram reported generic binary stream
  if (reportedMime && reportedMime !== 'application/octet-stream') {
    // Prevent mismatch where untrusted ?name= forces executable/script types onto binary payloads unless generic
    return reportedMime
  }
  return extMime || reportedMime || 'application/octet-stream'
}

function extractMediaFromMessage(msg: TgMessagePayload): TgFileMeta | null {
  if (msg.document) return msg.document
  if (msg.video) return msg.video
  if (msg.animation) return msg.animation
  if (msg.audio) return msg.audio
  if (msg.voice) return msg.voice
  if (msg.video_note) return msg.video_note
  if (msg.sticker) return msg.sticker
  if (msg.photo && msg.photo.length > 0) {
    return msg.photo[msg.photo.length - 1] ?? null
  }
  return null
}

function safeAsciiFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, '_').replace(/[^\x20-\x7E]/g, '_') || 'file'
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(input: string): Uint8Array {
  const clean = input.trim().replace(/-/g, '+').replace(/_/g, '/')
  const padLen = (4 - (clean.length % 4)) % 4
  const binary = atob(`${clean}${'='.repeat(padLen)}`)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

async function deriveSealKey(secret: string): Promise<CryptoKey> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`fylune-seal-v1:${secret}`),
  )
  return globalThis.crypto.subtle.importKey('raw', digest, 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
}

/**
 * Sealed token payload.
 * - `t`: bot token.
 * - `m` present: share token scoped to chat `c` and exactly the message IDs in `m`.
 * - `m` absent: legacy unscoped token (`c` = optional cache chat), or API key when `u` is 1.
 */
interface SealedBotPayload {
  t: string
  c?: string
  u?: 1
  m?: number[]
}

const MAX_SCOPED_MESSAGE_IDS = 500
const MAX_SHARE_SCOPES = 50
const SEAL_SECRET_REQUIRED_ERROR =
  'Public links and API keys need TELEGRAM_SEAL_SECRET configured on this server (it keeps your Bot Token encrypted inside links).'

function canSealTokens(): boolean {
  return Boolean(getEnv('TELEGRAM_SEAL_SECRET') && globalThis.crypto?.subtle)
}

function parseMessageIdList(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SCOPED_MESSAGE_IDS) {
    return null
  }
  const ids: number[] = []
  for (const raw of value) {
    if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw <= 0) return null
    if (!ids.includes(raw)) ids.push(raw)
  }
  return ids
}

/** Encrypts a payload with TELEGRAM_SEAL_SECRET. Returns null when no secret is configured. */
async function sealBotPayload(payload: SealedBotPayload): Promise<string | null> {
  if (!canSealTokens()) return null
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload))
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveSealKey(getEnv('TELEGRAM_SEAL_SECRET'))
  const cipherBuf = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, jsonBytes)
  return `s1.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(cipherBuf))}`
}

async function unsealBotPayload(sealed: string): Promise<SealedBotPayload | null> {
  try {
    let rawJson = ''
    if (sealed.startsWith('s1.')) {
      const secret = getEnv('TELEGRAM_SEAL_SECRET')
      if (!secret || !globalThis.crypto?.subtle) return null
      const [, ivPart, cipherPart] = sealed.split('.')
      if (!ivPart || !cipherPart) return null
      const iv = new Uint8Array(base64UrlToBytes(ivPart))
      const cipher = new Uint8Array(base64UrlToBytes(cipherPart))
      const key = await deriveSealKey(secret)
      const plainBuf = await globalThis.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        cipher,
      )
      rawJson = new TextDecoder().decode(plainBuf)
    } else if (sealed.startsWith('b1.')) {
      // Legacy unencrypted tokens: still accepted so existing links keep working, never issued anymore.
      rawJson = new TextDecoder().decode(base64UrlToBytes(sealed.slice(3)))
    } else {
      return null
    }

    const parsed = JSON.parse(rawJson) as { t?: unknown; c?: unknown; u?: unknown; m?: unknown }
    if (!parsed || typeof parsed.t !== 'string' || !BOT_TOKEN_RE.test(parsed.t.trim())) {
      return null
    }
    const chat =
      typeof parsed.c === 'string' && CHAT_ID_RE.test(parsed.c.trim()) ? parsed.c.trim() : undefined
    let scopedIds: number[] | undefined
    if (parsed.m !== undefined) {
      // Fail closed: a scoped token with a malformed scope must never act as an unscoped one.
      const ids = parseMessageIdList(parsed.m)
      if (!ids || !chat) return null
      scopedIds = ids
    }
    return {
      t: parsed.t.trim(),
      ...(chat ? { c: chat } : {}),
      ...(parsed.u === 1 ? { u: 1 as const } : {}),
      ...(scopedIds ? { m: scopedIds } : {}),
    }
  } catch {
    return null
  }
}

async function callTelegramBot<T>(
  botApiBase: string,
  token: string,
  method: string,
  payload: Record<string, unknown>,
): Promise<TgApiResult<T>> {
  try {
    const res = await fetch(`${botApiBase}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const text = await res.text()
    try {
      return JSON.parse(text) as TgApiResult<T>
    } catch {
      return {
        ok: false,
        error_code: res.status || 502,
        description: `Invalid response from Telegram Bot API (HTTP ${res.status}).`,
      }
    }
  } catch {
    return {
      ok: false,
      error_code: 502,
      description: 'Unable to reach Telegram Bot API.',
    }
  }
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: corsHeaders() })
}

function getMaxRelayBytes(): number {
  const customBase = getEnv('TELEGRAM_BOT_API_URL').replace(/\/+$/, '')
  const maxBytesEnv = Number(getEnv('TELEGRAM_HOSTING_MAX_BYTES'))
  return Number.isFinite(maxBytesEnv) && maxBytesEnv > 0
    ? maxBytesEnv
    : customBase
      ? SELF_HOSTED_BOT_MAX_BYTES
      : OFFICIAL_BOT_MAX_BYTES
}

interface NodeFsModule {
  existsSync: (filePath: string) => boolean
  statSync: (filePath: string) => { size: number; isFile: () => boolean }
  readFileSync: (filePath: string, encoding: 'utf8') => string
  createReadStream: (
    filePath: string,
    options?: { start?: number; end?: number },
  ) => unknown
}

interface NodeStreamModule {
  Readable: {
    toWeb: (nodeStream: unknown) => ReadableStream<Uint8Array>
  }
}

interface NodePathModule {
  sep: string
  isAbsolute: (filePath: string) => boolean
  resolve: (...paths: string[]) => string
}

async function importNodeBuiltin<T>(specifier: string): Promise<T | null> {
  try {
    return (await import(/* @vite-ignore */ specifier)) as T
  } catch {
    return null
  }
}

async function resolveLocalBotApiFile(
  botApiBase: string,
  filePath: string,
): Promise<{ resolvedPath: string; fs: NodeFsModule } | null> {
  if (botApiBase === DEFAULT_BOT_API_BASE) {
    return null
  }

  const [fs, pathMod] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
  ])
  if (!fs || !pathMod || !pathMod.isAbsolute(filePath)) return null

  const rootDir = getEnv('TELEGRAM_BOT_API_LOCAL_DIR') || '/var/lib/telegram-bot-api'
  const resolvedRoot = pathMod.resolve(rootDir)
  const resolvedPath = pathMod.resolve(filePath)
  const rootPrefix = resolvedRoot.endsWith(pathMod.sep) ? resolvedRoot : `${resolvedRoot}${pathMod.sep}`
  if (resolvedPath !== resolvedRoot && !resolvedPath.startsWith(rootPrefix)) {
    return null
  }

  if (!fs.existsSync(resolvedPath)) return null
  const stats = fs.statSync(resolvedPath)
  if (!stats.isFile()) return null
  return { resolvedPath, fs }
}

function parseByteRange(
  rangeHeader: string | null,
  totalSize: number,
): { kind: 'full' } | { kind: 'partial'; start: number; end: number } | { kind: 'invalid' } {
  if (!rangeHeader) return { kind: 'full' }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim())
  if (!match) return { kind: 'invalid' }

  const rawStart = match[1]
  const rawEnd = match[2]
  if (!rawStart && !rawEnd) return { kind: 'invalid' }

  let start: number
  let end: number
  if (!rawStart) {
    const suffixLength = Number(rawEnd)
    if (!Number.isFinite(suffixLength) || suffixLength <= 0 || totalSize === 0) {
      return { kind: 'invalid' }
    }
    start = Math.max(0, totalSize - suffixLength)
    end = totalSize - 1
  } else {
    start = Number(rawStart)
    end = rawEnd ? Number(rawEnd) : totalSize - 1
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      start >= totalSize ||
      end < start
    ) {
      return { kind: 'invalid' }
    }
    end = Math.min(end, totalSize - 1)
  }

  return { kind: 'partial', start, end }
}

async function tryServeLocalBotApiFile(
  botApiBase: string,
  filePath: string,
  rangeHeader: string | null,
  isHead: boolean,
  headers: Headers,
): Promise<Response | null> {
  const local = await resolveLocalBotApiFile(botApiBase, filePath)
  if (!local) return null

  const { resolvedPath, fs } = local
  const totalSize = fs.statSync(resolvedPath).size
  const parsedRange = parseByteRange(rangeHeader, totalSize)

  if (parsedRange.kind === 'invalid') {
    return new Response(null, {
      status: 416,
      headers: corsHeaders({
        'Content-Range': `bytes */${totalSize}`,
        'Accept-Ranges': 'bytes',
      }),
    })
  }

  const isPartial = parsedRange.kind === 'partial'
  const start = isPartial ? parsedRange.start : 0
  const end = isPartial ? parsedRange.end : Math.max(0, totalSize - 1)
  const chunkLength = totalSize === 0 ? 0 : end - start + 1

  headers.set('Content-Length', String(chunkLength))
  if (isPartial) {
    headers.set('Content-Range', `bytes ${start}-${end}/${totalSize}`)
  }

  if (isHead) {
    return new Response(null, {
      status: isPartial ? 206 : 200,
      headers,
    })
  }

  if (totalSize === 0) {
    return new Response(new Uint8Array(0), {
      status: 200,
      headers,
    })
  }

  const streamMod = await importNodeBuiltin<NodeStreamModule>('node:stream')
  if (!streamMod) return null

  const bodyStream = streamMod.Readable.toWeb(fs.createReadStream(resolvedPath, { start, end }))
  return new Response(bodyStream, {
    status: isPartial ? 206 : 200,
    headers,
  })
}

interface RelayTelegramMediaParams {
  request: Request
  botApiBase: string
  token: string
  targetCacheChat: string
  chatId: string
  msgId: number
  isHead: boolean
  requestedName?: string
  isShareMeta?: boolean
  forceDownload?: boolean
  metaOnly?: boolean
  cacheControl?: string
  maxBytes: number
  /** Share post opened with a scoped pointer token: return a token scoped to the bundle's files. */
  mintBundleScope?: boolean
}

function parseFolderTagFromCaption(caption?: string): { folderId: string | null; cleanCaption: string | null } {
  if (!caption) return { folderId: null, cleanCaption: null }
  const match = caption.match(/(?:^|\n)#fylune_folder:([^\s\n]+)/)
  if (!match) return { folderId: null, cleanCaption: caption.trim() || null }
  const folderId = match[1]?.trim() || null
  const cleanCaption = caption.replace(/(?:^|\n)#fylune_folder:[^\s\n]+/, '').trim() || null
  return { folderId, cleanCaption }
}

async function relayTelegramMedia(params: RelayTelegramMediaParams): Promise<Response> {
  const {
    request,
    botApiBase,
    token,
    targetCacheChat,
    chatId,
    msgId,
    isHead,
    requestedName = '',
    isShareMeta = false,
    forceDownload = false,
    metaOnly = false,
    cacheControl = 'public, max-age=31536000, immutable',
    maxBytes,
    mintBundleScope = false,
  } = params

  let tempForwardMsgId: number | null = null

  try {
    const forwarded = await callTelegramBot<TgMessagePayload>(botApiBase, token, 'forwardMessage', {
      chat_id: targetCacheChat,
      from_chat_id: chatId,
      message_id: msgId,
      disable_notification: true,
    })

    if (!forwarded.ok || !forwarded.result) {
      return jsonResponse(
        forwarded.error_code === 400 ? 404 : 502,
        {
          ok: false,
          error:
            forwarded.description ||
            'Bot could not read that message. Make sure your bot is an admin/member of the target channel/group.',
        },
        isHead,
      )
    }

    tempForwardMsgId = forwarded.result.message_id

    if (isShareMeta) {
      const shareTag = '#fylune_share_v1'
      let rawJson: string | null = null

      if (forwarded.result.text?.startsWith(shareTag)) {
        rawJson = forwarded.result.text.slice(shareTag.length).trim()
      } else if (
        forwarded.result.document &&
        (forwarded.result.caption ?? '').startsWith(shareTag)
      ) {
        const docInfo = await callTelegramBot<{ file_path?: string }>(
          botApiBase,
          token,
          'getFile',
          { file_id: forwarded.result.document.file_id },
        )
        if (docInfo.ok && docInfo.result?.file_path) {
          const localDoc = await resolveLocalBotApiFile(botApiBase, docInfo.result.file_path)
          if (localDoc) {
            const size = localDoc.fs.statSync(localDoc.resolvedPath).size
            if (size <= 512 * 1024) {
              rawJson = localDoc.fs.readFileSync(localDoc.resolvedPath, 'utf8').trim()
            }
          } else {
            const remoteDocPath = docInfo.result.file_path.replace(/^\/+/, '')
            const docRes = await fetch(`${botApiBase}/file/bot${token}/${remoteDocPath}`)
            if (docRes.ok) {
              const text = await docRes.text()
              if (text.length <= 512 * 1024) {
                rawJson = text.trim()
              }
            }
          }
        }
      }

      if (!rawJson) {
        return jsonResponse(
          404,
          { ok: false, error: 'Shared bundle post not found or invalid format.' },
          isHead,
        )
      }

      let bundle: Record<string, unknown>
      try {
        bundle = JSON.parse(rawJson) as Record<string, unknown>
      } catch {
        return jsonResponse(422, { ok: false, error: 'Malformed shared bundle JSON.' }, isHead)
      }
      if (!bundle || bundle.v !== 1 || typeof bundle.c !== 'string' || !Array.isArray(bundle.f)) {
        return jsonResponse(
          422,
          { ok: false, error: 'Corrupted shared bundle manifest.' },
          isHead,
        )
      }
      // Never hand out a token stored inside the post (older clients saved unscoped ones there).
      const publicBundle = { ...bundle }
      delete publicBundle.bt

      if (!mintBundleScope) {
        return jsonResponse(200, { ok: true, bundle: publicBundle }, isHead)
      }

      if (bundle.c !== chatId) {
        return jsonResponse(
          422,
          { ok: false, error: 'Shared bundle belongs to a different chat.' },
          isHead,
        )
      }
      const fileIds = parseMessageIdList(
        bundle.f.map((entry: unknown) =>
          entry && typeof entry === 'object' ? (entry as { id?: unknown }).id : undefined,
        ),
      )
      if (!fileIds) {
        return jsonResponse(422, { ok: false, error: 'Corrupted shared bundle manifest.' }, isHead)
      }
      const scopedBt = await sealBotPayload({ t: token, c: chatId, m: fileIds })
      if (!scopedBt) {
        return jsonResponse(503, { ok: false, error: SEAL_SECRET_REQUIRED_ERROR }, isHead)
      }
      return jsonResponse(200, { ok: true, bundle: publicBundle, bt: scopedBt }, isHead)
    }

    const media = extractMediaFromMessage(forwarded.result)

    if (!media) {
      return jsonResponse(
        404,
        {
          ok: false,
          error: 'The referenced Telegram message does not contain downloadable media.',
        },
        isHead,
      )
    }

    const resolvedName = requestedName || media.file_name || `file-${msgId}`
    const metaContentType = inferMimeType(media.mime_type, resolvedName)

    if (metaOnly) {
      const { folderId, cleanCaption } = parseFolderTagFromCaption(forwarded.result.caption)
      return jsonResponse(
        200,
        {
          ok: true,
          chatId,
          messageId: msgId,
          fileName: resolvedName,
          mimeType: metaContentType,
          size: typeof media.file_size === 'number' ? media.file_size : null,
          ...(folderId ? { folderId } : {}),
          ...(cleanCaption ? { caption: cleanCaption } : {}),
        },
        isHead,
      )
    }

    if (typeof media.file_size === 'number' && media.file_size > maxBytes) {
      return jsonResponse(
        413,
        {
          ok: false,
          error: `File exceeds the Bot API direct relay limit (${Math.round(maxBytes / (1024 * 1024))} MB). Configure TELEGRAM_BOT_API_URL with a self-hosted Bot API server for up to 2 GB.`,
        },
        isHead,
      )
    }

    const fileInfo = await callTelegramBot<{ file_id: string; file_path?: string; file_size?: number }>(
      botApiBase,
      token,
      'getFile',
      { file_id: media.file_id },
    )

    if (!fileInfo.ok || !fileInfo.result?.file_path) {
      const desc = fileInfo.description ?? 'Unable to resolve Telegram file path.'
      const status = desc.toLowerCase().includes('too big') ? 413 : 502
      return jsonResponse(status, { ok: false, error: desc }, isHead)
    }

    const fallbackExtName =
      fileInfo.result.file_path.split('/').pop() || `file-${msgId}`
    const fileName = requestedName || media.file_name || fallbackExtName
    const contentType = inferMimeType(media.mime_type, fileName, fileInfo.result.file_path)
    const asciiName = safeAsciiFilename(fileName)
    // Scriptable content types (SVG, HTML, JS, XML) must never render inline on Fylune's origin
    const allowInline = !forceDownload && isSafeInlineMime(contentType)
    const dispositionType = allowInline ? 'inline' : 'attachment'

    const headers = corsHeaders({
      'Content-Type': contentType,
      'Content-Disposition': `${dispositionType}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheControl,
    })

    const rangeHeader = request.headers.get('range')
    const localResponse = await tryServeLocalBotApiFile(
      botApiBase,
      fileInfo.result.file_path,
      rangeHeader,
      isHead,
      headers,
    )
    if (localResponse) {
      return localResponse
    }

    const remoteFilePath = fileInfo.result.file_path.replace(/^\/+/, '')
    const upstream = await fetch(`${botApiBase}/file/bot${token}/${remoteFilePath}`, {
      method: isHead ? 'HEAD' : 'GET',
      headers: rangeHeader ? { Range: rangeHeader } : undefined,
    })

    if (!upstream.ok && upstream.status !== 206) {
      return jsonResponse(
        502,
        {
          ok: false,
          error: `Upstream Telegram file server returned HTTP ${upstream.status}.`,
        },
        isHead,
      )
    }

    if (!isHead && !upstream.body) {
      return jsonResponse(
        502,
        { ok: false, error: 'Upstream Telegram response carried an empty body.' },
        false,
      )
    }

    const contentLength = upstream.headers.get('content-length')
    if (contentLength) {
      headers.set('Content-Length', contentLength)
    }
    const contentRange = upstream.headers.get('content-range')
    if (contentRange) {
      headers.set('Content-Range', contentRange)
    }

    if (isHead) {
      await upstream.body?.cancel().catch(() => undefined)
      return new Response(null, {
        status: upstream.status === 206 ? 206 : 200,
        headers,
      })
    }

    return new Response(upstream.body, {
      status: upstream.status === 206 ? 206 : 200,
      headers,
    })
  } catch {
    return jsonResponse(502, { ok: false, error: 'Unexpected CDN relay failure.' }, isHead)
  } finally {
    if (tempForwardMsgId !== null) {
      await callTelegramBot(botApiBase, token, 'deleteMessage', {
        chat_id: targetCacheChat,
        message_id: tempForwardMsgId,
      }).catch(() => undefined)
    }
  }
}

async function handleMediaRequest(request: Request, isHead: boolean): Promise<Response> {
  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return jsonResponse(400, { ok: false, error: 'Malformed request URL.' }, isHead)
  }

  if (isApiOpenApiRoute(url)) {
    const origin = getRequestPublicOrigin(request, url)
    return new Response(isHead ? null : JSON.stringify(buildOpenApiSpec(origin), null, 2), {
      status: 200,
      headers: corsHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      }),
    })
  }

  if (isApiFilesRoute(url)) {
    return handleApiFileGetOrHead(request, url, isHead)
  }

  const serverToken = getEnv('TELEGRAM_BOT_TOKEN')
  const cacheChatEnv = getEnv('TELEGRAM_CACHE_CHAT_ID')
  const allowedChatsEnv = getEnv('TELEGRAM_ALLOWED_CHAT_IDS')
  const sealSecretEnv = getEnv('TELEGRAM_SEAL_SECRET')
  const customBase = getEnv('TELEGRAM_BOT_API_URL').replace(/\/+$/, '')
  const botApiBase = customBase || DEFAULT_BOT_API_BASE
  const maxBytes = getMaxRelayBytes()

  let token = serverToken
  let dynamicCacheChat = ''
  let linkScope: { chatId: string; messageIds: number[] } | null = null

  if (!token) {
    const sealedParam = url.searchParams.get('bt')?.trim() ?? ''
    if (sealedParam) {
      const unsealed = await unsealBotPayload(sealedParam)
      if (unsealed) {
        token = unsealed.t
        if (unsealed.m && unsealed.c) {
          linkScope = { chatId: unsealed.c, messageIds: unsealed.m }
        } else {
          dynamicCacheChat = unsealed.c ?? ''
        }
      }
    } else {
      const headerToken = request.headers.get('x-fylune-bot-token')?.trim() ?? ''
      if (BOT_TOKEN_RE.test(headerToken)) {
        token = headerToken
      }
    }
  }

  if (url.searchParams.get('health') === '1') {
    let botUsername: string | null = null
    let canAccessChat: boolean | null = null
    let chatAccessError: string | null = null
    const checkChatId = url.searchParams.get('check_chat_id')?.trim() ?? ''

    if (token && checkChatId && /^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(checkChatId)) {
      const me = await callTelegramBot<{ id: number; username?: string }>(
        botApiBase,
        token,
        'getMe',
        {},
      )
      if (me.ok && me.result) {
        botUsername = me.result.username ?? null
        const member = await callTelegramBot<{ status?: string }>(
          botApiBase,
          token,
          'getChatMember',
          { chat_id: checkChatId, user_id: me.result.id },
        )
        if (member.ok && member.result) {
          const status = member.result.status ?? ''
          canAccessChat =
            status === 'administrator' || status === 'creator' || status === 'member'
          if (!canAccessChat) {
            chatAccessError = `Bot role is "${status}". Add it as Administrator to read/stream files.`
          }
        } else {
          canAccessChat = false
          chatAccessError =
            member.description || 'Bot is not added to this channel/group as Administrator yet.'
        }
      }
    }

    return jsonResponse(
      200,
      {
        ok: true,
        configured: Boolean(token),
        serverConfigured: Boolean(serverToken),
        hasSealSecret: Boolean(sealSecretEnv),
        hasCacheChat: Boolean(cacheChatEnv || dynamicCacheChat),
        maxBytes,
        hasCustomBotApi: Boolean(customBase),
        botUsername,
        canAccessChat,
        chatAccessError,
      },
      isHead,
    )
  }

  if (!token) {
    return jsonResponse(
      503,
      {
        ok: false,
        error:
          'Direct CDN hosting relay is not configured. Add your Bot Token in Fylune Settings or set TELEGRAM_BOT_TOKEN in Environment Variables.',
      },
      isHead,
    )
  }

  const chatId = url.searchParams.get('chat_id')?.trim() ?? ''
  const msgIdRaw = url.searchParams.get('msg_id')?.trim() ?? ''
  const requestedName = url.searchParams.get('name')?.trim() ?? ''
  const isShareMeta = url.searchParams.get('share') === '1'
  const forceDownload =
    url.searchParams.get('download') === '1' || url.searchParams.get('dl') === '1'

  if (!/^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(chatId) || !/^\d+$/.test(msgIdRaw)) {
    return jsonResponse(
      400,
      {
        ok: false,
        error: 'Invalid or missing chat_id or msg_id query parameters.',
      },
      isHead,
    )
  }

  if (allowedChatsEnv) {
    const allowedSet = new Set(
      allowedChatsEnv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
    if (allowedSet.size > 0 && !allowedSet.has(chatId)) {
      return jsonResponse(
        403,
        { ok: false, error: 'This chat ID is not permitted by TELEGRAM_ALLOWED_CHAT_IDS.' },
        isHead,
      )
    }
  }

  const msgId = Number(msgIdRaw)

  // Scoped share tokens open only the chat and messages they were issued for.
  if (linkScope && (chatId !== linkScope.chatId || !linkScope.messageIds.includes(msgId))) {
    return jsonResponse(
      403,
      { ok: false, error: 'This link does not grant access to that file.' },
      isHead,
    )
  }

  const targetCacheChat = cacheChatEnv || dynamicCacheChat || chatId

  return relayTelegramMedia({
    request,
    botApiBase,
    token,
    targetCacheChat,
    chatId,
    msgId,
    isHead,
    requestedName,
    isShareMeta,
    forceDownload,
    maxBytes,
    mintBundleScope: Boolean(linkScope) && isShareMeta,
  })
}

export async function GET(request: Request): Promise<Response> {
  return handleMediaRequest(request, false)
}

export async function HEAD(request: Request): Promise<Response> {
  return handleMediaRequest(request, true)
}

function isApiFilesRoute(url: URL): boolean {
  return (
    url.pathname === '/api/v1/files' ||
    url.pathname.startsWith('/api/v1/files/') ||
    url.searchParams.get('v1') === 'files'
  )
}

function isApiOpenApiRoute(url: URL): boolean {
  return (
    url.pathname === '/api/v1/openapi.json' ||
    url.searchParams.get('v1') === 'openapi'
  )
}

function extractMsgIdFromFilesUrl(url: URL): string {
  const pathPart = url.pathname.startsWith('/api/v1/files/')
    ? url.pathname.slice('/api/v1/files/'.length).split('/').filter(Boolean)[0] ?? ''
    : ''
  return (pathPart || url.searchParams.get('msg_id')?.trim()) ?? ''
}

function buildOpenApiSpec(origin: string): Record<string, unknown> {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Fylune Storage REST API',
      version: '1.0.0',
      description:
        'Open-source REST API for uploading, inspecting, downloading (with HTTP 206 Range support), and deleting files backed by your Telegram channel or group.',
    },
    servers: [{ url: origin }],
    security: [{ bearerAuth: [] }, { apiKeyHeader: [] }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Account-scoped fylune_k1.* key from Settings or static FYLUNE_API_KEY.',
        },
        apiKeyHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Fylune-Api-Key',
          description: 'Alternative header for fylune_k1.* key or FYLUNE_API_KEY.',
        },
      },
      schemas: {
        UploadResponse: {
          type: 'object',
          required: ['ok', 'messageId', 'chatId', 'fileName', 'mimeType', 'size', 'apiUrl'],
          properties: {
            ok: { type: 'boolean', const: true },
            messageId: { type: 'integer' },
            chatId: { type: 'string' },
            fileName: { type: 'string' },
            mimeType: { type: 'string' },
            size: { type: 'integer' },
            folderId: { type: 'string' },
            apiUrl: { type: 'string', format: 'uri' },
            cdnUrl: { type: 'string', format: 'uri' },
            downloadUrl: { type: 'string', format: 'uri' },
            shareUrl: { type: 'string', format: 'uri' },
            warning: {
              type: 'string',
              description: 'Set when public links could not be created (TELEGRAM_SEAL_SECRET missing).',
            },
          },
        },
        FileMetadataResponse: {
          type: 'object',
          required: ['ok', 'chatId', 'messageId', 'fileName', 'mimeType', 'size'],
          properties: {
            ok: { type: 'boolean', const: true },
            chatId: { type: 'string' },
            messageId: { type: 'integer' },
            fileName: { type: 'string' },
            mimeType: { type: 'string' },
            size: { type: ['integer', 'null'] },
            folderId: { type: 'string' },
            caption: { type: 'string' },
          },
        },
        DeleteResponse: {
          type: 'object',
          required: ['ok', 'chatId', 'messageId'],
          properties: {
            ok: { type: 'boolean', const: true },
            chatId: { type: 'string' },
            messageId: { type: 'integer' },
          },
        },
        ErrorResponse: {
          type: 'object',
          required: ['ok', 'error'],
          properties: {
            ok: { type: 'boolean', const: false },
            error: { type: 'string' },
          },
        },
      },
    },
    paths: {
      '/api/v1/openapi.json': {
        get: {
          operationId: 'getOpenApiSchema',
          summary: 'Fetch this OpenAPI 3.1 schema document',
          security: [],
          responses: {
            '200': {
              description: 'OpenAPI JSON schema',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
          },
        },
      },
      '/api/v1/files': {
        post: {
          operationId: 'uploadFile',
          summary: 'Upload a file into Telegram storage',
          parameters: [
            { name: 'name', in: 'query', schema: { type: 'string' }, description: 'Filename for raw binary uploads' },
            { name: 'chat_id', in: 'query', schema: { type: 'string' }, description: 'Target chat ID (required for server keys without default)' },
            { name: 'folder_id', in: 'query', schema: { type: 'string' }, description: 'Optional Fylune folder ID' },
          ],
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['file'],
                  properties: {
                    file: { type: 'string', format: 'binary' },
                    folder_id: { type: 'string' },
                    caption: { type: 'string' },
                    chat_id: { type: 'string' },
                  },
                },
              },
              'application/octet-stream': {
                schema: { type: 'string', format: 'binary' },
              },
            },
          },
          responses: {
            '201': {
              description: 'Uploaded file details and URLs',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/UploadResponse' } } },
            },
            '400': { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            '401': { description: 'Missing or invalid API key', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            '403': { description: 'Chat scope mismatch', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
          },
        },
      },
      '/api/v1/files/{msgId}': {
        parameters: [
          { name: 'msgId', in: 'path', required: true, schema: { type: 'integer' }, description: 'Telegram message ID' },
          { name: 'chat_id', in: 'query', schema: { type: 'string' }, description: 'Optional chat ID override' },
        ],
        get: {
          operationId: 'downloadOrInspectFile',
          summary: 'Download file bytes (with Range support) or inspect JSON metadata (?meta=1)',
          parameters: [
            { name: 'meta', in: 'query', schema: { type: 'string', enum: ['1'] }, description: 'Set meta=1 to return JSON file metadata without downloading bytes' },
            { name: 'download', in: 'query', schema: { type: 'string', enum: ['1'] }, description: 'Force Content-Disposition: attachment' },
            { name: 'name', in: 'query', schema: { type: 'string' }, description: 'Override downloaded filename' },
            { name: 'Range', in: 'header', schema: { type: 'string' }, description: 'Optional HTTP byte range (e.g. bytes=0-1023)' },
          ],
          responses: {
            '200': {
              description: 'File stream or JSON metadata when meta=1',
              content: {
                'application/octet-stream': { schema: { type: 'string', format: 'binary' } },
                'application/json': { schema: { $ref: '#/components/schemas/FileMetadataResponse' } },
              },
            },
            '206': { description: 'Partial content range response' },
            '401': { description: 'Missing or invalid API key', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            '404': { description: 'Message or media not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
          },
        },
        head: {
          operationId: 'headFile',
          summary: 'Inspect Content-Length, Content-Type, Accept-Ranges, and Content-Disposition',
          responses: {
            '200': { description: 'File headers' },
            '206': { description: 'Range headers' },
            '401': { description: 'Missing or invalid API key' },
            '404': { description: 'Message not found' },
          },
        },
        delete: {
          operationId: 'deleteFile',
          summary: 'Permanently delete the Telegram message backing this file',
          responses: {
            '200': { description: 'Deleted', content: { 'application/json': { schema: { $ref: '#/components/schemas/DeleteResponse' } } } },
            '401': { description: 'Missing or invalid API key', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            '404': { description: 'Message not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
          },
        },
      },
    },
  }
}

async function handleApiFileGetOrHead(
  request: Request,
  url: URL,
  isHead: boolean,
): Promise<Response> {
  const msgIdRaw = extractMsgIdFromFilesUrl(url)
  if (!/^\d+$/.test(msgIdRaw)) {
    return jsonResponse(
      400,
      {
        ok: false,
        error: 'Provide a numeric message ID (/api/v1/files/:msgId) or use GET /api/v1/openapi.json.',
      },
      isHead,
    )
  }

  const queryChatId = url.searchParams.get('chat_id')?.trim() ?? ''
  const auth = await resolveStorageApiAuth(request, queryChatId || undefined)
  if ('response' in auth) {
    return isHead ? new Response(null, { status: auth.response.status, headers: auth.response.headers }) : auth.response
  }

  const cacheChatEnv = getEnv('TELEGRAM_CACHE_CHAT_ID')
  const requestedName = url.searchParams.get('name')?.trim() ?? ''
  const forceDownload =
    url.searchParams.get('download') === '1' || url.searchParams.get('dl') === '1'
  const metaOnly = !isHead && url.searchParams.get('meta') === '1'

  return relayTelegramMedia({
    request,
    botApiBase: auth.botApiBase,
    token: auth.botToken,
    targetCacheChat: cacheChatEnv || auth.chatId,
    chatId: auth.chatId,
    msgId: Number(msgIdRaw),
    isHead,
    requestedName,
    forceDownload,
    metaOnly,
    cacheControl: 'private, no-store',
    maxBytes: getMaxRelayBytes(),
  })
}

function constantTimeMatch(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

function isChatAllowedByEnv(chatId: string): boolean {
  const allowedChatsEnv = getEnv('TELEGRAM_ALLOWED_CHAT_IDS')
  if (!allowedChatsEnv) return true
  const allowedSet = new Set(
    allowedChatsEnv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
  return allowedSet.size === 0 || allowedSet.has(chatId)
}

function extractApiCredential(request: Request): string {
  const auth = request.headers.get('authorization')?.trim() ?? ''
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim()
  }
  return request.headers.get('x-fylune-api-key')?.trim() ?? ''
}

async function resolveStorageApiAuth(
  request: Request,
  requestedChatId?: string,
): Promise<
  | { ok: true; botToken: string; chatId: string; isUserKey: boolean; botApiBase: string }
  | { ok: false; response: Response }
> {
  const customBase = getEnv('TELEGRAM_BOT_API_URL').replace(/\/+$/, '')
  const botApiBase = customBase || DEFAULT_BOT_API_BASE
  const rawCredential = extractApiCredential(request)

  if (!rawCredential) {
    return {
      ok: false,
      response: jsonResponse(401, {
        ok: false,
        error: 'Missing API key. Pass Authorization: Bearer <fylune_k1_or_server_key>.',
      }),
    }
  }

  // Case 1: Account-scoped API key generated inside Fylune Settings (fylune_k1.<sealed>)
  if (rawCredential.startsWith(API_KEY_PREFIX)) {
    const payload = await unsealBotPayload(rawCredential.slice(API_KEY_PREFIX.length))
    if (!payload || payload.u !== 1 || !payload.c) {
      return {
        ok: false,
        response: jsonResponse(401, {
          ok: false,
          error: 'Invalid, expired, or read-only Fylune API key.',
        }),
      }
    }
    if (requestedChatId && requestedChatId !== payload.c) {
      return {
        ok: false,
        response: jsonResponse(403, {
          ok: false,
          error: 'This API key is scoped strictly to a different Telegram channel.',
        }),
      }
    }
    if (!isChatAllowedByEnv(payload.c)) {
      return {
        ok: false,
        response: jsonResponse(403, {
          ok: false,
          error: 'This chat ID is not permitted by TELEGRAM_ALLOWED_CHAT_IDS.',
        }),
      }
    }
    return { ok: true, botToken: payload.t, chatId: payload.c, isUserKey: true, botApiBase }
  }

  // Case 2: Static server API key via FYLUNE_API_KEY + TELEGRAM_BOT_TOKEN
  const serverApiKey = getEnv('FYLUNE_API_KEY')
  const serverBotToken = getEnv('TELEGRAM_BOT_TOKEN')
  if (!serverApiKey || !constantTimeMatch(rawCredential, serverApiKey)) {
    return {
      ok: false,
      response: jsonResponse(401, {
        ok: false,
        error: 'Unauthorized API key.',
      }),
    }
  }
  if (!serverBotToken) {
    return {
      ok: false,
      response: jsonResponse(503, {
        ok: false,
        error: 'Server API key validated, but TELEGRAM_BOT_TOKEN is not configured.',
      }),
    }
  }

  const resolvedChatId =
    requestedChatId || getEnv('TELEGRAM_DEFAULT_CHAT_ID') || getEnv('TELEGRAM_CACHE_CHAT_ID')
  if (!CHAT_ID_RE.test(resolvedChatId)) {
    return {
      ok: false,
      response: jsonResponse(400, {
        ok: false,
        error:
          'Provide target chat_id (-100...) in query/form or set TELEGRAM_DEFAULT_CHAT_ID on server.',
      }),
    }
  }
  if (!isChatAllowedByEnv(resolvedChatId)) {
    return {
      ok: false,
      response: jsonResponse(403, {
        ok: false,
        error: 'This chat ID is not permitted by TELEGRAM_ALLOWED_CHAT_IDS.',
      }),
    }
  }
  return {
    ok: true,
    botToken: serverBotToken,
    chatId: resolvedChatId,
    isUserKey: false,
    botApiBase,
  }
}

async function encodeSingleFileShareToken(params: {
  chatId: string
  msgId: number
  fileName: string
  size: number
  mimeType: string
  bt?: string
}): Promise<string> {
  const bundleJson = JSON.stringify({
    v: 1,
    t: params.fileName,
    c: params.chatId,
    ...(params.bt ? { bt: params.bt } : {}),
    d: Date.now(),
    f: [{ id: params.msgId, n: params.fileName, s: params.size, m: params.mimeType }],
  })
  const inputBytes = new TextEncoder().encode(bundleJson)

  if (typeof CompressionStream === 'function') {
    const cs = new CompressionStream('deflate-raw')
    const writer = cs.writable.getWriter()
    await writer.write(inputBytes)
    await writer.close()
    const compressedBuf = await new Response(cs.readable).arrayBuffer()
    return bytesToBase64Url(new Uint8Array(compressedBuf))
  }
  return ''
}

function getRequestPublicOrigin(request: Request, url: URL): string {
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  if (proto && host) return `${proto}://${host}`
  return url.origin
}

async function handleApiFilesUpload(request: Request, url: URL): Promise<Response> {
  const customBase = getEnv('TELEGRAM_BOT_API_URL').replace(/\/+$/, '')
  const maxUploadBytes = customBase ? SELF_HOSTED_BOT_MAX_BYTES : OFFICIAL_BOT_UPLOAD_MAX_BYTES
  const contentLenRaw = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(contentLenRaw) && contentLenRaw > maxUploadBytes + 1024 * 1024) {
    return jsonResponse(413, {
      ok: false,
      error: `Upload exceeds relay limit of ${Math.round(maxUploadBytes / (1024 * 1024))} MB.`,
    })
  }

  const contentType = request.headers.get('content-type')?.toLowerCase() ?? ''
  let fileBlob: Blob
  let fileName: string
  let fileMime: string
  let formChatId = ''
  let folderId = ''
  let userCaption = ''

  if (contentType.includes('multipart/form-data')) {
    let form: FormData
    try {
      form = await request.formData()
    } catch {
      return jsonResponse(400, { ok: false, error: 'Malformed multipart/form-data payload.' })
    }
    const candidate = form.get('file') ?? form.get('document') ?? form.get('media')
    if (!candidate || typeof candidate === 'string') {
      return jsonResponse(400, {
        ok: false,
        error: 'Missing multipart file field ("file", "document", or "media").',
      })
    }
    fileBlob = candidate
    fileName =
      url.searchParams.get('name')?.trim() ||
      candidate.name?.trim() ||
      request.headers.get('x-file-name')?.trim() ||
      'upload.bin'
    fileMime = candidate.type || inferMimeType(undefined, fileName)
    const rawChat = form.get('chat_id')
    const rawFolder = form.get('folder_id') ?? form.get('folder')
    const rawCap = form.get('caption')
    if (typeof rawChat === 'string') formChatId = rawChat.trim()
    if (typeof rawFolder === 'string') folderId = rawFolder.trim()
    if (typeof rawCap === 'string') userCaption = rawCap.trim()
  } else {
    const rawBlob = await request.blob()
    if (rawBlob.size === 0) {
      return jsonResponse(400, {
        ok: false,
        error: 'Empty upload body. Send multipart/form-data or raw bytes with ?name=filename.',
      })
    }
    fileBlob = rawBlob
    fileName =
      url.searchParams.get('name')?.trim() ||
      request.headers.get('x-file-name')?.trim() ||
      `upload-${Date.now()}.bin`
    fileMime =
      (contentType && contentType !== 'application/octet-stream'
        ? contentType.split(';')[0]?.trim()
        : '') || inferMimeType(undefined, fileName)
  }

  if (fileBlob.size > maxUploadBytes) {
    return jsonResponse(413, {
      ok: false,
      error: `File size (${fileBlob.size} bytes) exceeds Telegram Bot upload limit (${maxUploadBytes} bytes).`,
    })
  }

  const queryChatId = url.searchParams.get('chat_id')?.trim() ?? ''
  const auth = await resolveStorageApiAuth(request, formChatId || queryChatId || undefined)
  if ('response' in auth) return auth.response

  folderId = folderId || url.searchParams.get('folder_id')?.trim() || url.searchParams.get('folder')?.trim() || ''
  if (folderId && !/^[A-Za-z0-9_-]{3,80}$/.test(folderId)) {
    return jsonResponse(400, { ok: false, error: 'Invalid folder_id format.' })
  }
  userCaption = userCaption || url.searchParams.get('caption')?.trim() || ''

  const cleanFileName = fileName.replace(/[\\/\r\n\0]+/g, '_').trim() || 'upload.bin'
  const tgForm = new FormData()
  tgForm.append('chat_id', auth.chatId)
  tgForm.append('disable_content_type_detection', 'true')
  tgForm.append(
    'document',
    new File([fileBlob], cleanFileName, { type: fileMime || 'application/octet-stream' }),
  )

  const combinedCaption = folderId
    ? `#fylune_folder:${folderId}${userCaption ? `\n${userCaption}` : ''}`
    : userCaption
  if (combinedCaption) {
    tgForm.append('caption', combinedCaption.slice(0, 1024))
  }

  let tgRes: TgApiResult<TgMessagePayload>
  try {
    const upstream = await fetch(`${auth.botApiBase}/bot${auth.botToken}/sendDocument`, {
      method: 'POST',
      body: tgForm,
    })
    tgRes = (await upstream.json()) as TgApiResult<TgMessagePayload>
  } catch {
    return jsonResponse(502, {
      ok: false,
      error: 'Unable to upload file to Telegram Bot API.',
    })
  }

  if (!tgRes.ok || !tgRes.result) {
    return jsonResponse(tgRes.error_code === 400 ? 400 : 502, {
      ok: false,
      error: tgRes.description || 'Telegram Bot API rejected the upload.',
    })
  }

  const msgId = tgRes.result.message_id
  const media = extractMediaFromMessage(tgRes.result)
  const finalSize = media?.file_size ?? fileBlob.size
  const finalMime = inferMimeType(media?.mime_type ?? fileMime, cleanFileName)

  const origin = getRequestPublicOrigin(request, url)
  const apiUrl = `${origin}/api/v1/files/${msgId}`

  // User keys carry their own bot token, so public links need a token scoped to this one file.
  let readOnlyBt: string | undefined
  if (auth.isUserKey) {
    const scoped = await sealBotPayload({ t: auth.botToken, c: auth.chatId, m: [msgId] })
    if (!scoped) {
      return jsonResponse(201, {
        ok: true,
        messageId: msgId,
        chatId: auth.chatId,
        fileName: cleanFileName,
        mimeType: finalMime,
        size: finalSize,
        ...(folderId ? { folderId } : {}),
        apiUrl,
        warning: `File uploaded, but no public links were created. ${SEAL_SECRET_REQUIRED_ERROR}`,
      })
    }
    readOnlyBt = scoped
  }

  const cdnBase = `${origin}/cdn/${encodeURIComponent(auth.chatId)}/${msgId}/${encodeURIComponent(cleanFileName)}`
  const cdnParams = new URLSearchParams()
  if (readOnlyBt) cdnParams.set('bt', readOnlyBt)
  const cdnQs = cdnParams.toString()
  const cdnUrl = cdnQs ? `${cdnBase}?${cdnQs}` : cdnBase
  cdnParams.set('download', '1')
  const downloadUrl = `${cdnBase}?${cdnParams.toString()}`

  const shareToken = await encodeSingleFileShareToken({
    chatId: auth.chatId,
    msgId,
    fileName: cleanFileName,
    size: finalSize,
    mimeType: finalMime,
    bt: readOnlyBt,
  })
  const shareUrl = shareToken ? `${origin}/s/${shareToken}` : null

  return jsonResponse(201, {
    ok: true,
    messageId: msgId,
    chatId: auth.chatId,
    fileName: cleanFileName,
    mimeType: finalMime,
    size: finalSize,
    ...(folderId ? { folderId } : {}),
    apiUrl,
    cdnUrl,
    downloadUrl,
    ...(shareUrl ? { shareUrl } : {}),
  })
}

export async function DELETE(request: Request): Promise<Response> {
  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return jsonResponse(400, { ok: false, error: 'Malformed request URL.' })
  }

  if (!isApiFilesRoute(url)) {
    return jsonResponse(404, { ok: false, error: 'DELETE is only supported on /api/v1/files.' })
  }

  const msgIdRaw = extractMsgIdFromFilesUrl(url)
  if (!/^\d+$/.test(msgIdRaw)) {
    return jsonResponse(400, { ok: false, error: 'Provide a numeric message ID (/api/v1/files/:msgId).' })
  }

  const queryChatId = url.searchParams.get('chat_id')?.trim() ?? ''
  const auth = await resolveStorageApiAuth(request, queryChatId || undefined)
  if ('response' in auth) return auth.response

  const messageId = Number(msgIdRaw)
  const delRes = await callTelegramBot<boolean>(auth.botApiBase, auth.botToken, 'deleteMessage', {
    chat_id: auth.chatId,
    message_id: messageId,
  })
  if (!delRes.ok) {
    return jsonResponse(delRes.error_code === 400 ? 404 : 502, {
      ok: false,
      error: delRes.description || 'Unable to delete file message from Telegram.',
    })
  }

  return jsonResponse(200, {
    ok: true,
    chatId: auth.chatId,
    messageId,
  })
}

export async function POST(request: Request): Promise<Response> {
  let reqUrl: URL
  try {
    reqUrl = new URL(request.url)
  } catch {
    return jsonResponse(400, { ok: false, error: 'Malformed request URL.' })
  }

  if (isApiFilesRoute(reqUrl)) {
    return handleApiFilesUpload(request, reqUrl)
  }

  try {
    const rawBody = await request.text()
    if (rawBody.length > 32 * 1024) {
      return jsonResponse(413, { ok: false, error: 'Request payload too large.' })
    }
    const parsed = JSON.parse(rawBody || '{}') as {
      botToken?: unknown
      checkChatId?: unknown
      mintApiKey?: unknown
      shareScopes?: unknown
    }
    const rawToken = typeof parsed.botToken === 'string' ? parsed.botToken.trim() : ''
    if (!BOT_TOKEN_RE.test(rawToken)) {
      return jsonResponse(400, {
        ok: false,
        error: 'Enter a valid Bot Token from @BotFather (e.g. 123456789:AAH...).',
      })
    }

    const customBase = getEnv('TELEGRAM_BOT_API_URL').replace(/\/+$/, '')
    const botApiBase = customBase || DEFAULT_BOT_API_BASE

    const me = await callTelegramBot<{ id: number; username?: string; first_name?: string }>(
      botApiBase,
      rawToken,
      'getMe',
      {},
    )
    if (!me.ok || !me.result) {
      return jsonResponse(400, {
        ok: false,
        error: me.description || 'Telegram rejected this Bot Token.',
      })
    }

    let canAccessChat: boolean | null = null
    let chatAccessError: string | null = null
    const checkChatId =
      typeof parsed.checkChatId === 'string' ? parsed.checkChatId.trim() : ''

    if (checkChatId && /^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(checkChatId)) {
      const member = await callTelegramBot<{ status?: string }>(
        botApiBase,
        rawToken,
        'getChatMember',
        { chat_id: checkChatId, user_id: me.result.id },
      )
      if (!member.ok || !member.result) {
        canAccessChat = false
        chatAccessError =
          member.description ||
          'Bot is not a member/admin of the active channel or group yet.'
      } else {
        const status = member.result.status ?? ''
        canAccessChat = status === 'administrator' || status === 'creator' || status === 'member'
        if (!canAccessChat) {
          chatAccessError = `Bot membership status is "${status}". Promote it to Administrator.`
        }
      }
    }

    const scopeChat = checkChatId && CHAT_ID_RE.test(checkChatId) ? checkChatId : ''
    const mintApiKey = parsed.mintApiKey === true

    let shareScopes: number[][] | null = null
    if (parsed.shareScopes !== undefined) {
      if (
        !Array.isArray(parsed.shareScopes) ||
        parsed.shareScopes.length === 0 ||
        parsed.shareScopes.length > MAX_SHARE_SCOPES
      ) {
        return jsonResponse(400, {
          ok: false,
          error: `shareScopes must list 1-${MAX_SHARE_SCOPES} scopes of message IDs.`,
        })
      }
      const scopes: number[][] = []
      for (const rawScope of parsed.shareScopes) {
        const ids = parseMessageIdList(rawScope)
        if (!ids) {
          return jsonResponse(400, {
            ok: false,
            error: `Each share scope needs 1-${MAX_SCOPED_MESSAGE_IDS} positive message IDs.`,
          })
        }
        scopes.push(ids)
      }
      shareScopes = scopes
    }

    if ((mintApiKey || shareScopes) && !canSealTokens()) {
      return jsonResponse(503, { ok: false, error: SEAL_SECRET_REQUIRED_ERROR })
    }
    if ((mintApiKey || shareScopes) && !scopeChat) {
      return jsonResponse(400, {
        ok: false,
        error: 'Select a Telegram Channel or Group storage target first.',
      })
    }
    if ((mintApiKey || shareScopes) && canAccessChat === false) {
      return jsonResponse(400, {
        ok: false,
        error:
          chatAccessError ||
          'Bot must be an Administrator of the target channel/group first.',
      })
    }

    let apiKey: string | null = null
    if (mintApiKey) {
      const keySealed = await sealBotPayload({ t: rawToken, c: scopeChat, u: 1 })
      if (keySealed) apiKey = `${API_KEY_PREFIX}${keySealed}`
    }

    const shareTokens: string[] = []
    for (const ids of shareScopes ?? []) {
      const scoped = await sealBotPayload({ t: rawToken, c: scopeChat, m: ids })
      if (scoped) shareTokens.push(scoped)
    }

    return jsonResponse(200, {
      ok: true,
      bot: {
        id: me.result.id,
        username: me.result.username ?? null,
        firstName: me.result.first_name ?? 'Telegram Bot',
      },
      canAccessChat,
      chatAccessError,
      hasSealSecret: canSealTokens(),
      ...(apiKey ? { apiKey } : {}),
      ...(shareScopes ? { shareTokens } : {}),
    })
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON request body.' })
  }
}
