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
const uploadCalls = []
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
    if (s.includes('/sendDocument')) {
      const form = init?.body
      const doc = form && typeof form.get === 'function' ? form.get('document') : null
      const caption = form && typeof form.get === 'function' ? form.get('caption') : ''
      const chat = form && typeof form.get === 'function' ? form.get('chat_id') : ''
      uploadCalls.push({ chat, caption, fileName: doc?.name ?? 'upload.bin', size: doc?.size ?? 0 })
      return new Response(
        JSON.stringify({
          ok: true,
          result: {
            message_id: 412,
            document: {
              file_id: 'doc_up_1',
              file_name: doc?.name ?? 'upload.bin',
              file_size: doc?.size ?? 4,
              mime_type: doc?.type || 'video/mp4',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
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

test('mints share tokens scoped to exact message IDs and resolves short share posts', async () => {
  process.env.TELEGRAM_SEAL_SECRET = 'ci-test-seal-secret-value'
  const botToken = '987654321:AAFakeSiteBotToken_0123456789abcdef'

  const sealRes = await mod.POST(
    new Request('https://example.com/api/raw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botToken, checkChatId: '-100123', shareScopes: [[50], [10, 12]] }),
    }),
  )
  assert.equal(sealRes.status, 200)
  const sealData = await sealRes.json()
  assert.equal(sealData.canAccessChat, true)
  assert.equal(sealData.hasSealSecret, true)
  assert.equal(sealData.sealedToken, undefined, 'unscoped tokens are no longer issued')
  assert.equal(sealData.shareTokens.length, 2)
  const [pointerToken, filesToken] = sealData.shareTokens
  assert.ok(pointerToken.startsWith('s1.') && filesToken.startsWith('s1.'))

  const healthRes = await mod.GET(
    new Request(
      `https://example.com/api/raw?health=1&check_chat_id=-100123&bt=${encodeURIComponent(pointerToken)}`,
    ),
  )
  const health = await healthRes.json()
  assert.equal(health.configured, true)
  assert.equal(health.canAccessChat, true)
  assert.equal(health.botUsername, 'fylune_test_bot')

  // A pointer token opens its share post and receives a token scoped to the bundle's files.
  forwardMode = 'share_text'
  const shareRes = await mod.GET(
    new Request(
      `https://example.com/api/raw?share=1&chat_id=-100123&msg_id=50&bt=${encodeURIComponent(pointerToken)}`,
    ),
  )
  assert.equal(shareRes.status, 200)
  assert.equal(shareRes.headers.get('x-robots-tag'), 'noindex, nofollow')
  const sharePayload = await shareRes.json()
  assert.equal(sharePayload.ok, true)
  assert.equal(sharePayload.bundle.t, 'Short Share Bundle')
  assert.equal(sharePayload.bundle.bt, undefined)
  assert.ok(sharePayload.bt.startsWith('s1.'))
  assert.equal(deleteCalls.length, 1)
  forwardMode = 'media'

  const bundleFileRes = await mod.GET(
    new Request(
      `https://example.com/api/raw?chat_id=-100123&msg_id=10&name=photo.png&bt=${encodeURIComponent(sharePayload.bt)}`,
    ),
  )
  assert.equal(bundleFileRes.status, 200)

  const outsideBundle = await mod.GET(
    new Request(
      `https://example.com/api/raw?chat_id=-100123&msg_id=11&name=photo.png&bt=${encodeURIComponent(sharePayload.bt)}`,
    ),
  )
  assert.equal(outsideBundle.status, 403)

  // The pointer token alone does not open the files themselves.
  const pointerOnFile = await mod.GET(
    new Request(
      `https://example.com/api/raw?chat_id=-100123&msg_id=10&name=photo.png&bt=${encodeURIComponent(pointerToken)}`,
    ),
  )
  assert.equal(pointerOnFile.status, 403)

  const tampered = await mod.GET(
    new Request(
      `https://example.com/api/raw?chat_id=-100123&msg_id=51&name=a.png&bt=${encodeURIComponent(pointerToken + 'x')}`,
    ),
  )
  assert.equal(tampered.status, 503)
  assert.ok(originalFetch)
})

test('scoped share tokens never open other messages or other chats (F-002)', async () => {
  process.env.TELEGRAM_SEAL_SECRET = 'ci-test-seal-secret-value'
  const botToken = '987654321:AAFakeSiteBotToken_0123456789abcdef'
  const res = await mod.POST(
    new Request('https://example.com/api/raw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botToken, checkChatId: '-100123', shareScopes: [[10]] }),
    }),
  )
  const [token] = (await res.json()).shareTokens
  const fetchWith = (chat, msg) =>
    mod.GET(
      new Request(
        `https://example.com/cdn?chat_id=${chat}&msg_id=${msg}&name=photo.png&bt=${encodeURIComponent(token)}`,
      ),
    )
  assert.equal((await fetchWith('-100123', 10)).status, 200)
  assert.equal((await fetchWith('-100123', 9)).status, 403)
  assert.equal((await fetchWith('-100123', 11)).status, 403)
  assert.equal((await fetchWith('-100777', 10)).status, 403)

  // Malformed scopes are rejected instead of falling back to an unscoped token.
  const badScope = await mod.POST(
    new Request('https://example.com/api/raw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botToken, checkChatId: '-100123', shareScopes: [[0]] }),
    }),
  )
  assert.equal(badScope.status, 400)
  const legacyBadScope = `b1.${Buffer.from(JSON.stringify({ t: botToken, c: '-100123', m: 'all' })).toString('base64url')}`
  const failClosed = await mod.GET(
    new Request(
      `https://example.com/api/raw?chat_id=-100123&msg_id=11&name=a.png&bt=${encodeURIComponent(legacyBadScope)}`,
    ),
  )
  assert.equal(failClosed.status, 503)
})

test('never issues readable tokens without TELEGRAM_SEAL_SECRET (F-001), legacy links keep working', async () => {
  const botToken = '987654321:AAFakeSiteBotToken_0123456789abcdef'
  const post = (body) =>
    mod.POST(
      new Request('https://example.com/api/raw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ botToken, checkChatId: '-100123', ...body }),
      }),
    )

  const verifyOnly = await post({})
  assert.equal(verifyOnly.status, 200)
  const verifyText = await verifyOnly.text()
  assert.ok(!verifyText.includes(botToken.split(':')[1]), 'bot token must not appear in any form')
  assert.equal(JSON.parse(verifyText).hasSealSecret, false)

  const scopes = await post({ shareScopes: [[10]] })
  assert.equal(scopes.status, 503)
  const apiKey = await post({ mintApiKey: true })
  assert.equal(apiKey.status, 503)

  // Links created before this change (unscoped b1 tokens) still open.
  const legacy = `b1.${Buffer.from(JSON.stringify({ t: botToken })).toString('base64url')}`
  const legacyRes = await mod.GET(
    new Request(
      `https://example.com/api/raw?chat_id=-100123&msg_id=10&name=photo.png&bt=${encodeURIComponent(legacy)}`,
    ),
  )
  assert.equal(legacyRes.status, 200)

  // Legacy user API keys still upload, but no public links are minted without the secret.
  const legacyKey = `fylune_k1.b1.${Buffer.from(JSON.stringify({ t: botToken, c: '-100123', u: 1 })).toString('base64url')}`
  const upRes = await mod.POST(
    new Request('https://cdn.example.org/api/v1/files?name=a.bin', {
      method: 'POST',
      headers: { Authorization: `Bearer ${legacyKey}` },
      body: Uint8Array.from([1, 2, 3]),
    }),
  )
  assert.equal(upRes.status, 201)
  const upData = await upRes.json()
  assert.equal(upData.cdnUrl, undefined)
  assert.equal(upData.shareUrl, undefined)
  assert.ok(upData.apiUrl.endsWith('/api/v1/files/412'))
  assert.match(upData.warning, /TELEGRAM_SEAL_SECRET/)
})

test('REST Storage API mints scoped fylune_k1 keys, uploads to Telegram, enforces scope, and deletes files', async () => {
  process.env.TELEGRAM_SEAL_SECRET = 'ci-test-seal-secret-value'
  const botToken = '987654321:AAFakeSiteBotToken_0123456789abcdef'
  uploadCalls.length = 0

  const keyRes = await mod.POST(
    new Request('https://example.com/api/raw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botToken, checkChatId: '-100123', mintApiKey: true }),
    }),
  )
  assert.equal(keyRes.status, 200)
  const keyData = await keyRes.json()
  assert.ok(keyData.apiKey && keyData.apiKey.startsWith('fylune_k1.s1.'))

  // Read-only share tokens must NOT be accepted as API keys on /api/v1/files
  const shareRes = await mod.POST(
    new Request('https://example.com/api/raw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botToken, checkChatId: '-100123', shareScopes: [[10]] }),
    }),
  )
  const [shareToken] = (await shareRes.json()).shareTokens
  assert.ok(shareToken)
  const readOnlyRejected = await mod.POST(
    new Request('https://example.com/api/v1/files?name=test.bin', {
      method: 'POST',
      headers: { Authorization: `Bearer fylune_k1.${shareToken}` },
      body: Uint8Array.from([1, 2, 3]),
    }),
  )
  assert.equal(readOnlyRejected.status, 401)

  // Missing auth fails with 401
  const noAuth = await mod.POST(
    new Request('https://example.com/api/v1/files?name=test.bin', {
      method: 'POST',
      body: Uint8Array.from([1, 2, 3]),
    }),
  )
  assert.equal(noAuth.status, 401)

  // Multipart upload with folder_id succeeds cleanly
  const fd = new FormData()
  fd.append('file', new File([Uint8Array.from([10, 20, 30, 40])], 'launch-clip.mp4', { type: 'video/mp4' }))
  fd.append('folder_id', 'fld-api')
  fd.append('caption', 'CI clip')

  const upRes = await mod.POST(
    new Request('https://cdn.example.org/api/v1/files', {
      method: 'POST',
      headers: { Authorization: `Bearer ${keyData.apiKey}` },
      body: fd,
    }),
  )
  assert.equal(upRes.status, 201)
  const upData = await upRes.json()
  assert.equal(upData.ok, true)
  assert.equal(upData.messageId, 412)
  assert.equal(upData.chatId, '-100123')
  assert.equal(upData.fileName, 'launch-clip.mp4')
  assert.equal(upData.folderId, 'fld-api')
  assert.ok(upData.cdnUrl.startsWith('https://cdn.example.org/cdn/-100123/412/launch-clip.mp4?bt='))
  assert.ok(upData.downloadUrl.includes('download=1'))
  assert.ok(upData.shareUrl && upData.shareUrl.startsWith('https://cdn.example.org/s/'))
  // The public link minted for this upload opens only this file.
  const uploadBt = new URL(upData.cdnUrl).searchParams.get('bt')
  const otherFile = await mod.GET(
    new Request(
      `https://cdn.example.org/api/raw?chat_id=-100123&msg_id=413&name=x.bin&bt=${encodeURIComponent(uploadBt)}`,
    ),
  )
  assert.equal(otherFile.status, 403)
  const fflate = await import('fflate')
  const tok = upData.shareUrl.split('/s/')[1]
  const decodedBundle = JSON.parse(new TextDecoder().decode(fflate.inflateSync(Buffer.from(tok, 'base64url'))))
  assert.equal(decodedBundle.v, 1)
  assert.equal(decodedBundle.f[0].id, 412)
  assert.equal(uploadCalls[0].caption, '#fylune_folder:fld-api\nCI clip')

  // Scoped user API key rejects uploading to a mismatched chat_id
  const wrongChat = await mod.POST(
    new Request('https://cdn.example.org/api/v1/files?chat_id=-100999&name=bad.bin', {
      method: 'POST',
      headers: { Authorization: `Bearer ${keyData.apiKey}` },
      body: Uint8Array.from([1, 2]),
    }),
  )
  assert.equal(wrongChat.status, 403)

  // Static server FYLUNE_API_KEY + raw binary upload + DELETE endpoint work cleanly
  process.env.FYLUNE_API_KEY = 'static-srv-secret'
  process.env.TELEGRAM_BOT_TOKEN = botToken
  process.env.TELEGRAM_DEFAULT_CHAT_ID = '-100555'

  const rawUp = await mod.POST(
    new Request('https://srv.example.org/api/v1/files?name=avatar.png', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer static-srv-secret',
        'Content-Type': 'image/png',
      },
      body: sampleBytes,
    }),
  )
  assert.equal(rawUp.status, 201)
  const rawJson = await rawUp.json()
  assert.equal(rawJson.chatId, '-100555')
  assert.equal(rawJson.cdnUrl, 'https://srv.example.org/cdn/-100555/412/avatar.png')
  assert.equal(rawJson.apiUrl, 'https://srv.example.org/api/v1/files/412')

  // Authenticated GET /api/v1/files/:msgId downloads binary bytes, enforces auth & scope, supports Range + ?meta=1 + HEAD
  const unauthGet = await mod.GET(new Request('https://cdn.example.org/api/v1/files/51'))
  assert.equal(unauthGet.status, 401)

  const wrongScopeGet = await mod.GET(
    new Request('https://cdn.example.org/api/v1/files/51?chat_id=-100999', {
      headers: { Authorization: `Bearer ${keyData.apiKey}` },
    }),
  )
  assert.equal(wrongScopeGet.status, 403)

  upstreamFileName = 'report.png'
  upstreamFileMime = 'image/png'
  deleteCalls.length = 0

  const authGet = await mod.GET(
    new Request('https://cdn.example.org/api/v1/files/51?download=1', {
      headers: { Authorization: `Bearer ${keyData.apiKey}` },
    }),
  )
  assert.equal(authGet.status, 200)
  assert.equal(authGet.headers.get('content-type'), 'image/png')
  assert.equal(authGet.headers.get('cache-control'), 'private, no-store')
  assert.ok((authGet.headers.get('content-disposition') ?? '').startsWith('attachment;'))
  assert.deepEqual(new Uint8Array(await authGet.arrayBuffer()), sampleBytes)
  assert.equal(deleteCalls.length, 1)

  const authRange = await mod.GET(
    new Request('https://srv.example.org/api/v1/files/51', {
      headers: { 'X-Fylune-Api-Key': 'static-srv-secret', Range: 'bytes=0-3' },
    }),
  )
  assert.equal(authRange.status, 206)
  assert.deepEqual(new Uint8Array(await authRange.arrayBuffer()), sampleBytes.slice(0, 4))

  const authHead = await mod.HEAD(
    new Request('https://srv.example.org/api/v1/files/51', {
      method: 'HEAD',
      headers: { Authorization: 'Bearer static-srv-secret' },
    }),
  )
  assert.equal(authHead.status, 200)
  assert.equal(authHead.headers.get('content-length'), String(sampleBytes.byteLength))

  const authMeta = await mod.GET(
    new Request('https://cdn.example.org/api/v1/files/51?meta=1', {
      headers: { Authorization: `Bearer ${keyData.apiKey}` },
    }),
  )
  assert.equal(authMeta.status, 200)
  const metaJson = await authMeta.json()
  assert.equal(metaJson.ok, true)
  assert.equal(metaJson.chatId, '-100123')
  assert.equal(metaJson.messageId, 51)
  assert.equal(metaJson.fileName, 'report.png')
  assert.equal(metaJson.size, sampleBytes.byteLength)

  // Missing msgId on GET /api/v1/files returns 400 JSON hint
  const missingId = await mod.GET(
    new Request('https://cdn.example.org/api/v1/files', {
      headers: { Authorization: `Bearer ${keyData.apiKey}` },
    }),
  )
  assert.equal(missingId.status, 400)

  // /api/v1/openapi.json serves a valid OpenAPI 3.1 schema reflecting request origin
  const specRes = await mod.GET(new Request('https://api.myhost.example/api/v1/openapi.json'))
  assert.equal(specRes.status, 200)
  const spec = await specRes.json()
  assert.equal(spec.openapi, '3.1.0')
  assert.equal(spec.servers[0].url, 'https://api.myhost.example')
  assert.ok(spec.paths['/api/v1/files'].post)
  assert.ok(spec.paths['/api/v1/files/{msgId}'].get)
  assert.ok(spec.paths['/api/v1/files/{msgId}'].head)
  assert.ok(spec.paths['/api/v1/files/{msgId}'].delete)
  assert.ok(spec.components.securitySchemes.bearerAuth)

  const specHead = await mod.HEAD(
    new Request('https://api.myhost.example/api/v1/openapi.json', { method: 'HEAD' }),
  )
  assert.equal(specHead.status, 200)
  assert.equal(await specHead.text(), '')

  const delRes = await mod.DELETE(
    new Request('https://srv.example.org/api/v1/files/412', {
      method: 'DELETE',
      headers: { 'X-Fylune-Api-Key': 'static-srv-secret' },
    }),
  )
  assert.equal(delRes.status, 200)
  const delJson = await delRes.json()
  assert.equal(delJson.ok, true)
  assert.equal(delJson.messageId, 412)

  delete process.env.FYLUNE_API_KEY
  delete process.env.TELEGRAM_BOT_TOKEN
  delete process.env.TELEGRAM_DEFAULT_CHAT_ID
})

test('streams self-hosted --local Bot API files with 200/206 Range and blocks path traversal', async () => {
  const os = await import('node:os')
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fylune-local-bot-api-'))
  const docDir = path.join(tmpRoot, 'bot123', 'documents')
  fs.mkdirSync(docDir, { recursive: true })
  const localFile = path.join(docDir, 'large-demo.bin')
  const payload = Buffer.from('0123456789ABCDEF')
  fs.writeFileSync(localFile, payload)

  const prevFetch = globalThis.fetch
  process.env.TELEGRAM_BOT_TOKEN = '123456:ABCDEF_ghijklm-1234567890'
  process.env.TELEGRAM_BOT_API_URL = 'http://telegram-bot-api:8081'
  process.env.TELEGRAM_BOT_API_LOCAL_DIR = tmpRoot
  process.env.TELEGRAM_CACHE_CHAT_ID = '-100999'

  let currentFilePath = localFile
  let remoteHttpDownloads = 0

  globalThis.fetch = async (url, init) => {
    const s = String(url)
    if (s.includes('/getFile')) {
      return new Response(
        JSON.stringify({
          ok: true,
          result: { file_id: 'file_local', file_path: currentFilePath, file_size: payload.byteLength },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (s.includes('/file/bot')) {
      remoteHttpDownloads += 1
      return new Response('Not found', { status: 404 })
    }
    return prevFetch(url, init)
  }

  try {
    const fullRes = await mod.GET(
      new Request('https://cdn.example.org/api/raw?chat_id=-100123&msg_id=88&name=large-demo.bin'),
    )
    assert.equal(fullRes.status, 200)
    assert.equal(fullRes.headers.get('content-length'), String(payload.byteLength))
    assert.deepEqual(Buffer.from(await fullRes.arrayBuffer()), payload)
    assert.equal(remoteHttpDownloads, 0)

    const rangeRes = await mod.GET(
      new Request('https://cdn.example.org/api/raw?chat_id=-100123&msg_id=88&name=large-demo.bin', {
        headers: { Range: 'bytes=4-9' },
      }),
    )
    assert.equal(rangeRes.status, 206)
    assert.equal(rangeRes.headers.get('content-range'), `bytes 4-9/${payload.byteLength}`)
    assert.equal(await rangeRes.text(), '456789')

    const headRes = await mod.HEAD(
      new Request('https://cdn.example.org/api/raw?chat_id=-100123&msg_id=88&name=large-demo.bin', {
        method: 'HEAD',
      }),
    )
    assert.equal(headRes.status, 200)
    assert.equal(headRes.headers.get('content-length'), String(payload.byteLength))
    assert.equal(await headRes.text(), '')

    // Path outside TELEGRAM_BOT_API_LOCAL_DIR must never be read locally
    currentFilePath = path.join(os.tmpdir(), 'outside-secret.txt')
    const traversalAttempt = await mod.GET(
      new Request('https://cdn.example.org/api/raw?chat_id=-100123&msg_id=88&name=large-demo.bin'),
    )
    assert.equal(traversalAttempt.status, 502)
    assert.equal(remoteHttpDownloads, 1)
  } finally {
    globalThis.fetch = prevFetch
    delete process.env.TELEGRAM_BOT_TOKEN
    delete process.env.TELEGRAM_BOT_API_URL
    delete process.env.TELEGRAM_BOT_API_LOCAL_DIR
    delete process.env.TELEGRAM_CACHE_CHAT_ID
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }
})
