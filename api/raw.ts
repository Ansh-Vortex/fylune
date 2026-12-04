/**
 * Optional zero-database Vercel Serverless CDN relay for direct media & file links.
 * Serves raw bytes at `/cdn/:chatId/:msgId/:fileName` with HTTP 200:
 * - Default serves `inline` so `<img src="...">` and `<video src="...">` embed directly.
 * - `?download=1` sets `Content-Disposition: attachment` for direct file downloads.
 * - `?health=1` returns relay readiness status without revealing tokens or IDs.
 *
 * Requires `TELEGRAM_BOT_TOKEN` in Vercel Environment Variables (and adding your bot to the
 * storage channel/group). Optional: `TELEGRAM_CACHE_CHAT_ID` & `TELEGRAM_BOT_API_URL`.
 */

declare const process:
  | {
      env: Record<string, string | undefined>
    }
  | undefined

const DEFAULT_BOT_API_BASE = 'https://api.telegram.org'
const OFFICIAL_BOT_MAX_BYTES = 20 * 1024 * 1024
const SELF_HOSTED_BOT_MAX_BYTES = 2 * 1024 * 1024 * 1024

interface TgFileMeta {
  file_id: string
  file_size?: number
  file_name?: string
  mime_type?: string
}

interface TgMessagePayload {
  message_id: number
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

function getEnv(key: string): string {
  return (typeof process !== 'undefined' ? process.env[key] : undefined)?.trim() ?? ''
}

function corsHeaders(extra?: Record<string, string>): Headers {
  const headers = new Headers({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Disposition',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'X-Content-Type-Options': 'nosniff',
  })
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      headers.set(k, v)
    }
  }
  return headers
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }),
  })
}

function inferMimeType(reportedMime: string | undefined, fileName: string, filePath?: string): string {
  if (reportedMime && reportedMime !== 'application/octet-stream') {
    return reportedMime
  }
  const probe = fileName || filePath || ''
  const dot = probe.lastIndexOf('.')
  if (dot > 0 && dot < probe.length - 1) {
    const ext = probe.slice(dot + 1).toLowerCase()
    if (MIME_BY_EXT[ext]) {
      return MIME_BY_EXT[ext]
    }
  }
  return reportedMime || 'application/octet-stream'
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

async function callTelegramBot<T>(
  botApiBase: string,
  token: string,
  method: string,
  payload: Record<string, unknown>,
): Promise<TgApiResult<T>> {
  const res = await fetch(`${botApiBase}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return (await res.json()) as TgApiResult<T>
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: corsHeaders() })
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const token = getEnv('TELEGRAM_BOT_TOKEN')
  const cacheChatEnv = getEnv('TELEGRAM_CACHE_CHAT_ID')
  const customBase = getEnv('TELEGRAM_BOT_API_URL').replace(/\/+$/, '')
  const botApiBase = customBase || DEFAULT_BOT_API_BASE
  const maxBytesEnv = Number(getEnv('TELEGRAM_HOSTING_MAX_BYTES'))
  const maxBytes =
    Number.isFinite(maxBytesEnv) && maxBytesEnv > 0
      ? maxBytesEnv
      : customBase
        ? SELF_HOSTED_BOT_MAX_BYTES
        : OFFICIAL_BOT_MAX_BYTES

  if (url.searchParams.get('health') === '1') {
    return jsonResponse(200, {
      ok: true,
      configured: Boolean(token),
      hasCacheChat: Boolean(cacheChatEnv),
      maxBytes,
      hasCustomBotApi: Boolean(customBase),
    })
  }

  if (!token) {
    return jsonResponse(503, {
      ok: false,
      error:
        'Direct CDN hosting relay is not configured. Set TELEGRAM_BOT_TOKEN in your Vercel Environment Variables and add that bot as admin of your storage channel/group.',
    })
  }

  const chatId = url.searchParams.get('chat_id')?.trim() ?? ''
  const msgIdRaw = url.searchParams.get('msg_id')?.trim() ?? ''
  const requestedName = url.searchParams.get('name')?.trim() ?? ''
  const forceDownload =
    url.searchParams.get('download') === '1' || url.searchParams.get('dl') === '1'

  if (!/^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(chatId) || !/^\d+$/.test(msgIdRaw)) {
    return jsonResponse(400, {
      ok: false,
      error: 'Invalid or missing chat_id or msg_id query parameters.',
    })
  }

  const msgId = Number(msgIdRaw)
  const targetCacheChat = cacheChatEnv || chatId
  let tempForwardMsgId: number | null = null

  try {
    const forwarded = await callTelegramBot<TgMessagePayload>(botApiBase, token, 'forwardMessage', {
      chat_id: targetCacheChat,
      from_chat_id: chatId,
      message_id: msgId,
      disable_notification: true,
    })

    if (!forwarded.ok || !forwarded.result) {
      return jsonResponse(forwarded.error_code === 400 ? 404 : 502, {
        ok: false,
        error:
          forwarded.description ||
          'Bot could not read that message. Make sure your bot is an admin/member of the target channel/group.',
      })
    }

    tempForwardMsgId = forwarded.result.message_id
    const media = extractMediaFromMessage(forwarded.result)

    if (!media) {
      return jsonResponse(404, {
        ok: false,
        error: 'The referenced Telegram message does not contain downloadable media.',
      })
    }

    if (typeof media.file_size === 'number' && media.file_size > maxBytes) {
      return jsonResponse(413, {
        ok: false,
        error: `File exceeds the Bot API direct relay limit (${Math.round(maxBytes / (1024 * 1024))} MB). Configure TELEGRAM_BOT_API_URL with a self-hosted Bot API server for up to 2 GB.`,
      })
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
      return jsonResponse(status, { ok: false, error: desc })
    }

    const rangeHeader = request.headers.get('range')
    const upstream = await fetch(`${botApiBase}/file/bot${token}/${fileInfo.result.file_path}`, {
      headers: rangeHeader ? { Range: rangeHeader } : undefined,
    })
    if ((!upstream.ok && upstream.status !== 206) || !upstream.body) {
      return jsonResponse(502, {
        ok: false,
        error: `Upstream Telegram file server returned HTTP ${upstream.status}.`,
      })
    }

    const fallbackExtName =
      fileInfo.result.file_path.split('/').pop() || `file-${msgId}`
    const fileName = requestedName || media.file_name || fallbackExtName
    const contentType = inferMimeType(media.mime_type, fileName, fileInfo.result.file_path)
    const asciiName = safeAsciiFilename(fileName)
    const dispositionType = forceDownload ? 'attachment' : 'inline'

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

    return new Response(upstream.body, {
      status: upstream.status === 206 ? 206 : 200,
      headers,
    })
  } finally {
    if (tempForwardMsgId !== null) {
      void callTelegramBot(botApiBase, token, 'deleteMessage', {
        chat_id: targetCacheChat,
        message_id: tempForwardMsgId,
      }).catch(() => undefined)
    }
  }
}
