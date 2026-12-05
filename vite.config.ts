import path from 'node:path'
import { Readable } from 'node:stream'
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import {
  DELETE as handleRawDelete,
  GET as handleRawGet,
  HEAD as handleRawHead,
  OPTIONS as handleRawOptions,
  POST as handleRawPost,
} from './api/raw.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function createCdnRelayPlugin(): Plugin {
  const attachMiddleware = (
    middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void },
    env: Record<string, string>,
  ) => {
    // Expose server-only hosting env vars (from .env / .env.local) to api/raw.ts on localhost without leaking to client bundle
    if (env.TELEGRAM_BOT_TOKEN && !process.env.TELEGRAM_BOT_TOKEN) {
      process.env.TELEGRAM_BOT_TOKEN = env.TELEGRAM_BOT_TOKEN
    }
    if (env.TELEGRAM_CACHE_CHAT_ID && !process.env.TELEGRAM_CACHE_CHAT_ID) {
      process.env.TELEGRAM_CACHE_CHAT_ID = env.TELEGRAM_CACHE_CHAT_ID
    }
    if (env.TELEGRAM_BOT_API_URL && !process.env.TELEGRAM_BOT_API_URL) {
      process.env.TELEGRAM_BOT_API_URL = env.TELEGRAM_BOT_API_URL
    }
    if (env.TELEGRAM_ALLOWED_CHAT_IDS && !process.env.TELEGRAM_ALLOWED_CHAT_IDS) {
      process.env.TELEGRAM_ALLOWED_CHAT_IDS = env.TELEGRAM_ALLOWED_CHAT_IDS
    }
    if (env.TELEGRAM_SEAL_SECRET && !process.env.TELEGRAM_SEAL_SECRET) {
      process.env.TELEGRAM_SEAL_SECRET = env.TELEGRAM_SEAL_SECRET
    }
    if (env.FYLUNE_API_KEY && !process.env.FYLUNE_API_KEY) {
      process.env.FYLUNE_API_KEY = env.FYLUNE_API_KEY
    }
    if (env.TELEGRAM_DEFAULT_CHAT_ID && !process.env.TELEGRAM_DEFAULT_CHAT_ID) {
      process.env.TELEGRAM_DEFAULT_CHAT_ID = env.TELEGRAM_DEFAULT_CHAT_ID
    }

    middlewares.use((req, res, next) => {
      const rawUrl = req.url ?? '/'
      let targetUrl: URL | null = null
      let isUploadRoute = false

      try {
        const parsed = new URL(rawUrl, `http://${req.headers.host || 'localhost'}`)
        if (parsed.pathname === '/api/raw') {
          targetUrl = parsed
        } else if (
          parsed.pathname === '/api/v1/files' ||
          parsed.pathname.startsWith('/api/v1/files/') ||
          parsed.pathname === '/api/v1/openapi.json'
        ) {
          targetUrl = parsed
          isUploadRoute = true
        } else if (parsed.pathname.startsWith('/cdn/')) {
          const parts = parsed.pathname.slice('/cdn/'.length).split('/')
          if (parts.length >= 3 && parts[0] && parts[1]) {
            targetUrl = new URL('/api/raw', parsed.origin)
            parsed.searchParams.forEach((v, k) => targetUrl?.searchParams.set(k, v))
            targetUrl.searchParams.set('chat_id', decodeURIComponent(parts[0]))
            targetUrl.searchParams.set('msg_id', decodeURIComponent(parts[1]))
            targetUrl.searchParams.set('name', decodeURIComponent(parts.slice(2).join('/')))
          }
        }
      } catch {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ ok: false, error: 'Malformed URL or percent-encoding.' }))
        return
      }

      if (!targetUrl) {
        next()
        return
      }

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

      void (async () => {
        try {
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) {
            if (typeof v === 'string') headers.set(k, v)
            else if (Array.isArray(v)) headers.set(k, v.join(', '))
          }

          let requestInit: RequestInit & { duplex?: 'half' }
          if (req.method === 'POST' && isUploadRoute) {
            requestInit = {
              method: req.method,
              headers,
              body: Readable.toWeb(req) as unknown as BodyInit,
              duplex: 'half',
            }
          } else if (req.method === 'POST') {
            const chunks: Buffer[] = []
            let total = 0
            for await (const chunk of req) {
              const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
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
          const webResponse =
            req.method === 'OPTIONS'
              ? handleRawOptions()
              : req.method === 'HEAD'
                ? await handleRawHead(webReq)
                : req.method === 'POST'
                  ? await handleRawPost(webReq)
                  : req.method === 'DELETE'
                    ? await handleRawDelete(webReq)
                    : await handleRawGet(webReq)

          res.statusCode = webResponse.status
          webResponse.headers.forEach((value, key) => {
            res.setHeader(key, value)
          })

          if (req.method === 'HEAD' || !webResponse.body) {
            res.end()
            return
          }

          const nodeStream = Readable.fromWeb(
            webResponse.body as unknown as NodeWebReadableStream,
          )
          const onClose = () => {
            nodeStream.destroy()
          }
          res.on('close', onClose)
          res.on('error', () => {
            nodeStream.destroy()
          })
          nodeStream.on('error', (streamErr) => {
            res.off('close', onClose)
            if (!res.destroyed) {
              res.destroy(streamErr instanceof Error ? streamErr : undefined)
            }
          })
          nodeStream.on('end', () => {
            res.off('close', onClose)
          })
          nodeStream.pipe(res)
        } catch {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok: false, error: 'Local CDN relay error' }))
        }
      })()
    })
  }

  return {
    name: 'fylune-cdn-relay',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '')
      attachMiddleware(server.middlewares, env)
    },
    configurePreviewServer(server) {
      const env = loadEnv('production', process.cwd(), '')
      attachMiddleware(server.middlewares, env)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), createCdnRelayPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    exclude: ['@mtcute/wasm'],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@mtcute')) return 'mtcute-vendor'
          if (id.includes('node_modules/@radix-ui')) return 'radix-vendor'
          if (id.includes('node_modules/motion')) return 'motion-vendor'
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor'
          }
          return undefined
        },
      },
    },
  },
})
