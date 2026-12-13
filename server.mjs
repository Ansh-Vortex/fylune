import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { Readable } from 'node:stream'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(__dirname, 'dist')
const relayModulePath = path.resolve(__dirname, 'dist-server', 'raw.js')

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return
  const raw = fs.readFileSync(filePath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx <= 0) continue
    const key = trimmed.slice(0, eqIdx).trim()
    let val = trimmed.slice(eqIdx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (key && !(key in process.env)) {
      process.env[key] = val
    }
  }
}

loadEnvFile(path.resolve(__dirname, '.env'))
loadEnvFile(path.resolve(__dirname, '.env.local'))

if (!fs.existsSync(distDir) || !fs.existsSync(relayModulePath)) {
  console.error('Missing dist/ or dist-server/raw.js. Run "pnpm build" before starting server.')
  process.exit(1)
}

const relay = await import(pathToFileURL(relayModulePath).href)

const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
}

// Keep in sync with the app route headers in vercel.json.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https: wss://*.web.telegram.org",
  "frame-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

function setSecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY)
  // Only meaningful behind an HTTPS reverse proxy; browsers ignore it over plain HTTP.
  if (String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
}

async function handleRelayRequest(req, res, targetUrl, isUploadRoute = false) {
  if (
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    req.method !== 'POST' &&
    req.method !== 'DELETE' &&
    req.method !== 'OPTIONS'
  ) {
    res.statusCode = 405
    res.setHeader('Allow', 'GET, HEAD, POST, DELETE, OPTIONS')
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ ok: false, error: 'Method Not Allowed' }))
    return
  }

  try {
    const headers = new Headers()
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === 'string') headers.set(k, v)
      else if (Array.isArray(v)) headers.set(k, v.join(', '))
    }

    let requestInit
    if (req.method === 'POST' && isUploadRoute) {
      requestInit = {
        method: req.method,
        headers,
        body: Readable.toWeb(req),
        duplex: 'half',
      }
    } else if (req.method === 'POST') {
      const chunks = []
      let total = 0
      for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        total += buf.length
        if (total > 32 * 1024) {
          res.statusCode = 413
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok: false, error: 'Payload Too Large' }))
          return
        }
        chunks.push(buf)
      }
      requestInit = {
        method: req.method,
        headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }
    } else {
      requestInit = {
        method: req.method,
        headers,
      }
    }

    const webReq = new Request(targetUrl.toString(), requestInit)
    const webRes =
      req.method === 'OPTIONS'
        ? relay.OPTIONS()
        : req.method === 'HEAD'
          ? await relay.HEAD(webReq)
          : req.method === 'POST'
            ? await relay.POST(webReq)
            : req.method === 'DELETE'
              ? await relay.DELETE(webReq)
              : await relay.GET(webReq)

    res.statusCode = webRes.status
    webRes.headers.forEach((value, key) => {
      res.setHeader(key, value)
    })

    if (req.method === 'HEAD' || !webRes.body) {
      res.end()
      return
    }

    const nodeStream = Readable.fromWeb(webRes.body)
    const onClose = () => nodeStream.destroy()
    res.on('close', onClose)
    res.on('error', () => nodeStream.destroy())
    nodeStream.on('error', (err) => {
      res.off('close', onClose)
      if (!res.destroyed) res.destroy(err instanceof Error ? err : undefined)
    })
    nodeStream.on('end', () => res.off('close', onClose))
    nodeStream.pipe(res)
  } catch {
    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json')
    }
    res.end(JSON.stringify({ ok: false, error: 'Relay execution failure' }))
  }
}

// Per-IP limit for relay routes: every relay request spends Telegram Bot API calls, and
// flooding them can get the bot rate-limited or banned. 0 disables it.
const rawRelayLimit = process.env.RELAY_RATE_LIMIT_PER_MINUTE
const RELAY_RATE_LIMIT_PER_MINUTE =
  rawRelayLimit === undefined || rawRelayLimit.trim() === '' ? 600 : Number(rawRelayLimit)
// Set TRUST_PROXY=1 only behind one reverse proxy that appends X-Forwarded-For.
const TRUST_PROXY = process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true'
const relayHits = new Map()
setInterval(() => relayHits.clear(), 60_000).unref()

function getClientIp(req) {
  if (TRUST_PROXY) {
    const forwarded = String(req.headers['x-forwarded-for'] || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
    // The last entry is the one added by the trusted proxy; earlier ones are client-supplied.
    const last = forwarded[forwarded.length - 1]
    if (last) return last
  }
  return req.socket.remoteAddress || 'unknown'
}

function isRelayRateLimited(req) {
  if (!Number.isFinite(RELAY_RATE_LIMIT_PER_MINUTE) || RELAY_RATE_LIMIT_PER_MINUTE <= 0) {
    return false
  }
  const ip = getClientIp(req)
  const count = (relayHits.get(ip) || 0) + 1
  relayHits.set(ip, count)
  return count > RELAY_RATE_LIMIT_PER_MINUTE
}

function serveStaticFile(req, res, filePath, isAsset) {
  const ext = path.extname(filePath).toLowerCase()
  const mime = STATIC_MIME[ext] || 'application/octet-stream'
  const stat = fs.statSync(filePath)

  setSecurityHeaders(req, res)
  res.setHeader('Content-Type', mime)
  res.setHeader('Content-Length', stat.size)
  res.setHeader(
    'Cache-Control',
    isAsset ? 'public, max-age=31536000, immutable' : 'no-cache, no-store, must-revalidate',
  )
  res.statusCode = 200

  if (req.method === 'HEAD') {
    res.end()
    return
  }

  const stream = fs.createReadStream(filePath)
  stream.on('error', () => {
    if (!res.destroyed) res.destroy()
  })
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

const server = http.createServer((req, res) => {
  const rawUrl = req.url || '/'
  let parsed
  try {
    parsed = new URL(rawUrl, `http://${req.headers.host || 'localhost'}`)
  } catch {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ ok: false, error: 'Malformed request URL' }))
    return
  }

  // Relay routes: /api/raw, /api/v1/files, and /cdn/:chatId/:msgId/:fileName
  let relayUrl = null
  let isUploadRoute = false
  if (parsed.pathname === '/api/raw') {
    relayUrl = parsed
  } else if (
    parsed.pathname === '/api/v1/files' ||
    parsed.pathname.startsWith('/api/v1/files/') ||
    parsed.pathname === '/api/v1/openapi.json'
  ) {
    relayUrl = parsed
    isUploadRoute = true
  } else if (parsed.pathname.startsWith('/cdn/')) {
    const parts = parsed.pathname.slice('/cdn/'.length).split('/')
    if (parts.length >= 3 && parts[0] && parts[1]) {
      try {
        relayUrl = new URL('/api/raw', parsed.origin)
        parsed.searchParams.forEach((v, k) => relayUrl.searchParams.set(k, v))
        relayUrl.searchParams.set('chat_id', decodeURIComponent(parts[0]))
        relayUrl.searchParams.set('msg_id', decodeURIComponent(parts[1]))
        relayUrl.searchParams.set('name', decodeURIComponent(parts.slice(2).join('/')))
      } catch {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ ok: false, error: 'Malformed CDN path encoding' }))
        return
      }
    }
  }

  if (relayUrl) {
    if (isRelayRateLimited(req)) {
      res.statusCode = 429
      res.setHeader('Retry-After', '60')
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ ok: false, error: 'Too many requests. Try again in a minute.' }))
      return
    }
    void handleRelayRequest(req, res, relayUrl, isUploadRoute)
    return
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET, HEAD')
    res.end('Method Not Allowed')
    return
  }

  let decodedPath = '/'
  try {
    decodedPath = decodeURIComponent(parsed.pathname)
  } catch {
    res.statusCode = 400
    res.end('Bad Request')
    return
  }

  const relativePath = decodedPath.replace(/^\/+/, '')
  const candidate = path.resolve(distDir, relativePath || 'index.html')
  const withinDist = candidate === distDir || candidate.startsWith(`${distDir}${path.sep}`)

  if (withinDist && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    serveStaticFile(req, res, candidate, decodedPath.startsWith('/assets/'))
    return
  }

  // Do not fall back to index.html for missing hashed assets
  if (decodedPath.startsWith('/assets/')) {
    res.statusCode = 404
    res.end('Not Found')
    return
  }

  const indexHtml = path.join(distDir, 'index.html')
  serveStaticFile(req, res, indexHtml, false)
})

const port = Number(process.env.PORT || 3000)
const host = process.env.HOST || '0.0.0.0'

server.listen(port, host, () => {
  console.log(`Fylune server running on http://${host}:${port}`)
})

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down Fylune server...`)
  server.close(() => {
    process.exit(0)
  })
  setTimeout(() => {
    process.exit(1)
  }, 8000).unref()
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
