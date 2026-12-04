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
const SELF_HOSTED_BOT_MAX_BYTES = 2 * 1024 * 1024 * 1024
const BOT_TOKEN_RE = /^\d{5,}:[A-Za-z0-9_-]{20,}$/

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
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range, X-Fylune-Bot-Token',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Disposition',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox; default-src 'none'",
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

async function sealBotPayload(payload: { t: string; c?: string }): Promise<{
  sealedToken: string
  encrypted: boolean
}> {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload))
  const secret = getEnv('TELEGRAM_SEAL_SECRET')
  if (secret && globalThis.crypto?.subtle) {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
    const key = await deriveSealKey(secret)
    const cipherBuf = await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      jsonBytes,
    )
    return {
      sealedToken: `s1.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(cipherBuf))}`,
      encrypted: true,
    }
  }
  return {
    sealedToken: `b1.${bytesToBase64Url(jsonBytes)}`,
    encrypted: false,
  }
}

async function unsealBotPayload(sealed: string): Promise<{ t: string; c?: string } | null> {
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
      rawJson = new TextDecoder().decode(base64UrlToBytes(sealed.slice(3)))
    } else {
      return null
    }

    const parsed = JSON.parse(rawJson) as { t?: unknown; c?: unknown }
    if (!parsed || typeof parsed.t !== 'string' || !BOT_TOKEN_RE.test(parsed.t.trim())) {
      return null
    }
    return {
      t: parsed.t.trim(),
      ...(typeof parsed.c === 'string' && /^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(parsed.c.trim())
        ? { c: parsed.c.trim() }
        : {}),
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
  } catch (err) {
    return {
      ok: false,
      error_code: 502,
      description: err instanceof Error ? err.message : 'Unable to reach Telegram Bot API.',
    }
  }
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: corsHeaders() })
}

async function handleMediaRequest(request: Request, isHead: boolean): Promise<Response> {
  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return jsonResponse(400, { ok: false, error: 'Malformed request URL.' }, isHead)
  }

  const serverToken = getEnv('TELEGRAM_BOT_TOKEN')
  const cacheChatEnv = getEnv('TELEGRAM_CACHE_CHAT_ID')
  const allowedChatsEnv = getEnv('TELEGRAM_ALLOWED_CHAT_IDS')
  const sealSecretEnv = getEnv('TELEGRAM_SEAL_SECRET')
  const customBase = getEnv('TELEGRAM_BOT_API_URL').replace(/\/+$/, '')
  const botApiBase = customBase || DEFAULT_BOT_API_BASE
  const maxBytesEnv = Number(getEnv('TELEGRAM_HOSTING_MAX_BYTES'))
  const maxBytes =
    Number.isFinite(maxBytesEnv) && maxBytesEnv > 0
      ? maxBytesEnv
      : customBase
        ? SELF_HOSTED_BOT_MAX_BYTES
        : OFFICIAL_BOT_MAX_BYTES

  let token = serverToken
  let dynamicCacheChat = ''

  if (!token) {
    const sealedParam = url.searchParams.get('bt')?.trim() ?? ''
    if (sealedParam) {
      const unsealed = await unsealBotPayload(sealedParam)
      if (unsealed) {
        token = unsealed.t
        dynamicCacheChat = unsealed.c ?? ''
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
  const targetCacheChat = cacheChatEnv || dynamicCacheChat || chatId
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
          const docRes = await fetch(`${botApiBase}/file/bot${token}/${docInfo.result.file_path}`)
          if (docRes.ok) {
            const text = await docRes.text()
            if (text.length <= 512 * 1024) {
              rawJson = text.trim()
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

      try {
        const bundle = JSON.parse(rawJson) as { v?: unknown; c?: unknown; f?: unknown }
        if (!bundle || bundle.v !== 1 || typeof bundle.c !== 'string' || !Array.isArray(bundle.f)) {
          return jsonResponse(
            422,
            { ok: false, error: 'Corrupted shared bundle manifest.' },
            isHead,
          )
        }
        return jsonResponse(200, { ok: true, bundle }, isHead)
      } catch {
        return jsonResponse(422, { ok: false, error: 'Malformed shared bundle JSON.' }, isHead)
      }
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

    const rangeHeader = request.headers.get('range')
    const upstream = await fetch(`${botApiBase}/file/bot${token}/${fileInfo.result.file_path}`, {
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
      'Cache-Control': 'public, max-age=31536000, immutable',
    })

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
  } catch (err) {
    return jsonResponse(
      502,
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Unexpected CDN relay failure.',
      },
      isHead,
    )
  } finally {
    if (tempForwardMsgId !== null) {
      await callTelegramBot(botApiBase, token, 'deleteMessage', {
        chat_id: targetCacheChat,
        message_id: tempForwardMsgId,
      }).catch(() => undefined)
    }
  }
}

export async function GET(request: Request): Promise<Response> {
  return handleMediaRequest(request, false)
}

export async function HEAD(request: Request): Promise<Response> {
  return handleMediaRequest(request, true)
}

export async function POST(request: Request): Promise<Response> {
  try {
    const rawBody = await request.text()
    if (rawBody.length > 32 * 1024) {
      return jsonResponse(413, { ok: false, error: 'Request payload too large.' })
    }
    const parsed = JSON.parse(rawBody || '{}') as {
      botToken?: unknown
      cacheChatId?: unknown
      checkChatId?: unknown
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

    const cacheChatId =
      typeof parsed.cacheChatId === 'string' &&
      /^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(parsed.cacheChatId.trim())
        ? parsed.cacheChatId.trim()
        : undefined

    const sealed = await sealBotPayload({
      t: rawToken,
      ...(cacheChatId ? { c: cacheChatId } : {}),
    })

    return jsonResponse(200, {
      ok: true,
      bot: {
        id: me.result.id,
        username: me.result.username ?? null,
        firstName: me.result.first_name ?? 'Telegram Bot',
      },
      canAccessChat,
      chatAccessError,
      sealedToken: sealed.sealedToken,
      encrypted: sealed.encrypted,
    })
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON request body.' })
  }
}
