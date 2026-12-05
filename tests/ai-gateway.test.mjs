import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test, { afterEach, before } from 'node:test'

const cwd = process.cwd()
const require = createRequire(path.join(cwd, 'package.json'))
const ts = require('typescript')

let ai
const originalFetch = globalThis.fetch

before(async () => {
  const source = fs.readFileSync(path.join(cwd, 'src', 'lib', 'ai', 'ai-gateway.ts'), 'utf8')
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  ai = await import(
    `data:text/javascript;base64,${Buffer.from(transpiled.outputText).toString('base64')}`
  )
})

afterEach(() => {
  globalThis.fetch = originalFetch
})

test('exposes all 10 official, local, and custom gateways', () => {
  const ids = ai.AI_GATEWAY_PRESETS.map((p) => p.id)
  assert.deepEqual(ids, [
    'openai',
    'anthropic',
    'gemini',
    'openrouter',
    'groq',
    'mistral',
    'deepseek',
    'xai',
    'ollama',
    'custom',
  ])

  const ollama = ai.getGatewayPreset('ollama')
  assert.equal(ollama.requiresApiKey, false)
  assert.equal(ollama.isLocal, true)

  const custom = ai.getGatewayPreset('custom')
  assert.equal(custom.requiresApiKey, false)
})

test('validates gateway base URLs and custom header JSON strictly', () => {
  assert.equal(ai.validateGatewayBaseUrl('').ok, false)
  assert.equal(ai.validateGatewayBaseUrl('ftp://example.com/v1').ok, false)
  assert.deepEqual(ai.validateGatewayBaseUrl('https://api.example.com/v1///'), {
    ok: true,
    url: 'https://api.example.com/v1',
  })

  assert.deepEqual(ai.parseCustomHeadersJson(''), { ok: true, headers: {} })
  assert.equal(ai.parseCustomHeadersJson('[1,2]').ok, false)
  assert.equal(ai.parseCustomHeadersJson('{"x":{"nested":true}}').ok, false)
  assert.deepEqual(ai.parseCustomHeadersJson('{"x-title":"Fylune","x-num":1}'), {
    ok: true,
    headers: { 'x-title': 'Fylune', 'x-num': '1' },
  })
})

test('sanitizeSuggestedFileName cleans markdown noise and preserves original extension', () => {
  assert.equal(
    ai.sanitizeSuggestedFileName('`Q4 Revenue Report 2026.csv`\nextra text', 'IMG_1024.PDF'),
    'q4-revenue-report-2026.PDF',
  )
  assert.equal(
    ai.sanitizeSuggestedFileName('   ', 'notes.md'),
    'notes.md',
  )
})

test('routes OpenAI-compatible gateways including custom headers and image vision', async () => {
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Looks like a clean invoice.' } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const settings = {
    activeGateway: 'custom',
    profiles: {
      custom: {
        protocol: 'openai',
        baseUrl: 'https://gateway.internal.example/v1',
        model: 'my-vision-model',
        apiKey: 'tok-123',
        customHeaders: '{"cf-aig-authorization":"Bearer cf-999"}',
      },
    },
    updatedAt: 1,
  }

  const res = await ai.runAiCompletion(settings, {
    prompt: 'Describe this screenshot',
    systemPrompt: 'Be brief',
    attachment: {
      fileName: 'shot.png',
      mimeType: 'image/png',
      bytes: Uint8Array.from([137, 80, 78, 71]),
    },
  })

  assert.equal(res.text, 'Looks like a clean invoice.')
  assert.equal(res.model, 'my-vision-model')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://gateway.internal.example/v1/chat/completions')
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tok-123')
  assert.equal(calls[0].init.headers['cf-aig-authorization'], 'Bearer cf-999')

  const body = JSON.parse(calls[0].init.body)
  assert.equal(body.messages[0].role, 'system')
  assert.equal(body.messages[1].content[1].type, 'image_url')
  assert.ok(body.messages[1].content[1].image_url.url.startsWith('data:image/png;base64,'))
})

test('chains Groq audio Whisper transcription into chat completion', async () => {
  const calls = []
  globalThis.fetch = async (url, init) => {
    const s = String(url)
    calls.push({ url: s, init })
    if (s.endsWith('/audio/transcriptions')) {
      return new Response(JSON.stringify({ text: 'Meeting starts at 9 AM.' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Summary: 9 AM meeting.' } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const settings = {
    activeGateway: 'groq',
    profiles: {
      groq: {
        baseUrl: 'https://api.groq.com/openai/v1',
        model: 'llama-3.3-70b-versatile',
        apiKey: 'gsk_test_key',
      },
    },
    updatedAt: 1,
  }

  const res = await ai.runAiCompletion(settings, {
    prompt: 'Summarize this voice note',
    attachment: {
      fileName: 'voice.ogg',
      mimeType: 'audio/ogg',
      bytes: Uint8Array.from([1, 2, 3, 4]),
    },
  })

  assert.equal(res.text, 'Summary: 9 AM meeting.')
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'https://api.groq.com/openai/v1/audio/transcriptions')
  assert.equal(calls[1].url, 'https://api.groq.com/openai/v1/chat/completions')
  assert.ok(calls[1].init.body.includes('Meeting starts at 9 AM.'))
})

test('routes Anthropic Messages API with direct-browser header and native PDF attachment', async () => {
  let seen = null
  globalThis.fetch = async (url, init) => {
    seen = { url: String(url), init }
    return new Response(
      JSON.stringify({ content: [{ type: 'text', text: 'PDF analyzed successfully.' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const settings = {
    activeGateway: 'anthropic',
    profiles: {
      anthropic: {
        baseUrl: 'https://api.anthropic.com/v1',
        model: 'claude-3-5-haiku-latest',
        apiKey: 'sk-ant-test',
      },
    },
    updatedAt: 1,
  }

  const res = await ai.runAiCompletion(settings, {
    prompt: 'Summarize PDF',
    attachment: {
      fileName: 'doc.pdf',
      mimeType: 'application/pdf',
      bytes: Uint8Array.from([37, 80, 68, 70]),
    },
  })

  assert.equal(res.text, 'PDF analyzed successfully.')
  assert.equal(seen.url, 'https://api.anthropic.com/v1/messages')
  assert.equal(seen.init.headers['x-api-key'], 'sk-ant-test')
  assert.equal(seen.init.headers['anthropic-dangerous-direct-browser-access'], 'true')
  const parsed = JSON.parse(seen.init.body)
  assert.equal(parsed.messages[0].content[0].type, 'document')
  assert.equal(parsed.messages[0].content[0].source.media_type, 'application/pdf')
})

test('routes Google Gemini native inlineData and custom Gemini proxy', async () => {
  let seen = null
  globalThis.fetch = async (url, init) => {
    seen = { url: String(url), init }
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'Gemini heard the audio.' }] } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const settings = {
    activeGateway: 'gemini',
    profiles: {
      gemini: {
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: 'gemini-2.5-flash',
        apiKey: 'AIzaTestKey',
      },
    },
    updatedAt: 1,
  }

  const res = await ai.runAiCompletion(settings, {
    prompt: 'What is in this clip?',
    systemPrompt: 'Short reply',
    attachment: {
      fileName: 'clip.mp3',
      mimeType: 'audio/mpeg',
      bytes: Uint8Array.from([73, 68, 51]),
    },
  })

  assert.equal(res.text, 'Gemini heard the audio.')
  assert.equal(
    seen.url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=AIzaTestKey',
  )
  const parsed = JSON.parse(seen.init.body)
  assert.equal(parsed.systemInstruction.parts[0].text, 'Short reply')
  assert.equal(parsed.contents[0].parts[1].inlineData.mimeType, 'audio/mpeg')
})

test('supports local Ollama without an API key and surfaces helpful CORS error hint', async () => {
  globalThis.fetch = async (url, init) => {
    const s = String(url)
    if (s === 'http://localhost:11434/api/tags') {
      return new Response(
        JSON.stringify({ models: [{ name: 'qwen2.5:7b' }, { name: 'llama3.2' }] }),
        { status: 200 },
      )
    }
    assert.equal(init.headers.Authorization, undefined)
    throw new TypeError('Failed to fetch')
  }

  const settings = {
    activeGateway: 'ollama',
    profiles: {
      ollama: {
        baseUrl: 'http://localhost:11434/v1',
        model: 'qwen2.5:7b',
        apiKey: '',
      },
    },
    updatedAt: 1,
  }

  const models = await ai.fetchGatewayModels(settings)
  assert.deepEqual(models, ['qwen2.5:7b', 'llama3.2'])

  await assert.rejects(
    () => ai.testAiGatewayConnection(settings),
    /OLLAMA_ORIGINS/,
  )
})
