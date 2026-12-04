import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test, { before, afterEach } from 'node:test'

const cwd = process.cwd()
const require = createRequire(path.join(cwd, 'package.json'))
const ts = require('typescript')

let mod
const sampleBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
let upstreamFileMime = 'image/png'
let upstreamFileName = 'photo.png'
let forwardMode = 'media'
const deleteCalls = []
const originalFetch = globalThis.fetch

before(async () => {
  const source = fs.readFileSync(path.join(cwd, 'api', 'raw.ts'), 'utf8')
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  mod = await import(
    `data:text/javascript;base64,${Buffer.from(transpiled.outputText).toString('base64')}`
  )

  globalThis.fetch = async (url, init) => {
    const s = String(url)
    if (s.includes('/getMe')) {
      return new Response(
        JSON.stringify({
          ok: true,
          result: { id: 999111, username: 'fylune_test_bot', first_name: 'Fylune Bot' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (s.includes('/getChatMember')) {
      return new Response(JSON.stringify({ ok: true, result: { status: 'administrator' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (s.includes('/forwardMessage')) {
      if (forwardMode === 'share_text') {
        return new Response(
          JSON.stringify({
            ok: true,
            result: {
              message_id: 998,
              text: `#fylune_share_v1\n${JSON.stringify({
                v: 1,
                t: 'Short Share Bundle',
                c: '-100123',
                d: 1733320000000,
                f: [{ id: 10, n: 'photo.png', s: 12, m: 'image/png' }],
              })}`,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(
        JSON.stringify({
          ok: true,
          result: {
            message_id: 999,
            document: {
              file_id: 'file_abc',
              file_size: sampleBytes.byteLength,
              file_name: upstreamFileName,
              mime_type: upstreamFileMime,
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (s.includes('/getFile')) {
      return new Response(
        JSON.stringify({
          ok: true,
          result: {
            file_id: 'file_abc',
            file_path: 'docs/test_file',
            file_size: sampleBytes.byteLength,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (s.includes('/deleteMessage')) {
      deleteCalls.push(init?.body ?? '')
      return new Response(JSON.stringify({ ok: true, result: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (s.includes('/file/bot')) {
      const range = init?.headers && new Headers(init.headers).get('range')
      if (range === 'bytes=0-3') {
        const slice = sampleBytes.slice(0, 4)
        return new Response(init?.method === 'HEAD' ? null : slice, {
          status: 206,
          headers: {
            'Content-Length': String(slice.byteLength),
            'Content-Range': `bytes 0-3/${sampleBytes.byteLength}`,
          },
        })
      }
      return new Response(init?.method === 'HEAD' ? null : sampleBytes, {
        status: 200,
        headers: { 'Content-Length': String(sampleBytes.byteLength) },
      })
    }
    throw new Error(`Unexpected fetch URL: ${s}`)
  }
})

afterEach(() => {
  delete process.env.TELEGRAM_BOT_TOKEN
  delete process.env.TELEGRAM_ALLOWED_CHAT_IDS
  delete process.env.TELEGRAM_SEAL_SECRET
  deleteCalls.length = 0
  forwardMode = 'media'
  upstreamFileMime = 'image/png'
  upstreamFileName = 'photo.png'
})

test('serves safe inline PNG with sandbox CSP and awaits temp message deletion', async () => {
  process.env.TELEGRAM_BOT_TOKEN = '123456:FAKE_TOKEN_FOR_TEST_012345'
  const res = await mod.GET(
    new Request('https://example.com/api/raw?chat_id=-100123&msg_id=10&name=photo.png'),
  )
  assert.equal(res.status, 200)
  assert.ok(res.headers.get('content-disposition')?.startsWith('inline; filename="photo.png"'))
  assert.equal(res.headers.get('content-security-policy'), "sandbox; default-src 'none'")
  assert.equal(new Uint8Array(await res.arrayBuffer()).byteLength, sampleBytes.byteLength)
  assert.equal(deleteCalls.length, 1)
})

test('forces attachment download on scriptable SVG and HTML files', async () => {
  process.env.TELEGRAM_BOT_TOKEN = '123456:FAKE_TOKEN_FOR_TEST_012345'
  upstreamFileMime = 'image/svg+xml'
  upstreamFileName = 'xss.svg'
  const svgRes = await mod.GET(
    new Request('https://example.com/api/raw?chat_id=-100123&msg_id=11&name=xss.svg'),
  )
  assert.ok(svgRes.headers.get('content-disposition')?.startsWith('attachment; filename="xss.svg"'))

  upstreamFileMime = 'text/html'
  upstreamFileName = 'payload.html'
  const htmlRes = await mod.GET(
    new Request('https://example.com/api/raw?chat_id=-100123&msg_id=12&name=payload.html'),
  )
  assert.ok(
    htmlRes.headers.get('content-disposition')?.startsWith('attachment; filename="payload.html"'),
  )
})

test('supports HTTP 206 byte ranges, HEAD requests, allowlist, and param validation', async () => {
  process.env.TELEGRAM_BOT_TOKEN = '123456:FAKE_TOKEN_FOR_TEST_012345'
  upstreamFileMime = 'video/mp4'
  upstreamFileName = 'clip.mp4'

  const rangeRes = await mod.GET(
    new Request('https://example.com/api/raw?chat_id=-100123&msg_id=13&name=clip.mp4', {
      headers: { Range: 'bytes=0-3' },
    }),
  )
  assert.equal(rangeRes.status, 206)
  assert.equal(rangeRes.headers.get('content-range'), `bytes 0-3/${sampleBytes.byteLength}`)
  assert.equal(new Uint8Array(await rangeRes.arrayBuffer()).byteLength, 4)

  const headRes = await mod.HEAD(
    new Request('https://example.com/api/raw?chat_id=-100123&msg_id=14&name=clip.mp4', {
      method: 'HEAD',
    }),
  )
  assert.equal(headRes.status, 200)
  assert.equal(headRes.body, null)

  process.env.TELEGRAM_ALLOWED_CHAT_IDS = '-100999'
  const blockedRes = await mod.GET(
    new Request('https://example.com/api/raw?chat_id=-100123&msg_id=15&name=clip.mp4'),
  )
  assert.equal(blockedRes.status, 403)
  delete process.env.TELEGRAM_ALLOWED_CHAT_IDS

  const badRes = await mod.GET(new Request('https://example.com/api/raw?chat_id=bad&msg_id=abc'))
  assert.equal(badRes.status, 400)
})

test('verifies and seals site-saved Bot Token with AES-256-GCM and resolves short share posts', async () => {
  process.env.TELEGRAM_SEAL_SECRET = 'ci-test-seal-secret-value'
  const botToken = '987654321:AAFakeSiteBotToken_0123456789abcdef'

  const sealRes = await mod.POST(
    new Request('https://example.com/api/raw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botToken, checkChatId: '-100123' }),
    }),
  )
  assert.equal(sealRes.status, 200)
  const sealData = await sealRes.json()
  assert.equal(sealData.encrypted, true)
  assert.ok(sealData.sealedToken.startsWith('s1.'))
  assert.equal(sealData.canAccessChat, true)

  const healthRes = await mod.GET(
    new Request(
      `https://example.com/api/raw?health=1&check_chat_id=-100123&bt=${encodeURIComponent(sealData.sealedToken)}`,
    ),
  )
  const health = await healthRes.json()
  assert.equal(health.configured, true)
  assert.equal(health.canAccessChat, true)
  assert.equal(health.botUsername, 'fylune_test_bot')

  forwardMode = 'share_text'
  const shareRes = await mod.GET(
    new Request(
      `https://example.com/api/raw?share=1&chat_id=-100123&msg_id=50&bt=${encodeURIComponent(sealData.sealedToken)}`,
    ),
  )
  assert.equal(shareRes.status, 200)
  const sharePayload = await shareRes.json()
  assert.equal(sharePayload.ok, true)
  assert.equal(sharePayload.bundle.t, 'Short Share Bundle')
  assert.equal(deleteCalls.length, 1)

  const tampered = await mod.GET(
    new Request(
      `https://example.com/api/raw?chat_id=-100123&msg_id=51&name=a.png&bt=${encodeURIComponent(sealData.sealedToken + 'x')}`,
    ),
  )
  assert.equal(tampered.status, 503)
  assert.ok(originalFetch)
})
