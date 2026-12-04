import path from 'node:path'
import { Readable } from 'node:stream'
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { GET as handleRawGet, OPTIONS as handleRawOptions } from './api/raw.ts'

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

    middlewares.use((req, res, next) => {
      const rawUrl = req.url ?? '/'
      const parsed = new URL(rawUrl, `http://${req.headers.host || 'localhost'}`)
      let targetUrl: URL | null = null

      if (parsed.pathname === '/api/raw') {
        targetUrl = parsed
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

      if (!targetUrl) {
        next()
        return
      }

      void (async () => {
        try {
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) {
            if (typeof v === 'string') headers.set(k, v)
            else if (Array.isArray(v)) headers.set(k, v.join(', '))
          }

          const webResponse =
            req.method === 'OPTIONS'
              ? handleRawOptions()
              : await handleRawGet(new Request(targetUrl.toString(), { method: req.method, headers }))

          res.statusCode = webResponse.status
          webResponse.headers.forEach((value, key) => {
            res.setHeader(key, value)
          })

          if (!webResponse.body) {
            res.end()
            return
          }

          const nodeStream = Readable.fromWeb(
            webResponse.body as unknown as NodeWebReadableStream,
          )
          nodeStream.on('error', () => {
            if (!res.writableEnded) res.end()
          })
          nodeStream.pipe(res)
        } catch (err) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(
            JSON.stringify({
              ok: false,
              error: err instanceof Error ? err.message : 'Local CDN relay error',
            }),
          )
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
