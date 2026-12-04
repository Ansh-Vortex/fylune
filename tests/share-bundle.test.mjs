import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test, { before } from 'node:test'
import { pathToFileURL } from 'node:url'

const cwd = process.cwd()
const require = createRequire(path.join(cwd, 'package.json'))
const ts = require('typescript')

let shareMod

before(async () => {
  // Resolve fflate + strip type-only imports from share-bundle.ts cleanly without bundler
  const fflatePath = pathToFileURL(require.resolve('fflate')).href
  const source = fs
    .readFileSync(path.join(cwd, 'src', 'lib', 'files', 'share-bundle.ts'), 'utf8')
    .replace("from 'fflate'", `from '${fflatePath}'`)
    .replace("import { normalizeHostingOrigin } from './hosting-utils'", 'const normalizeHostingOrigin = (b) => (b && /^https?:\\/\\//i.test(b.trim())) ? b.trim().replace(/\\/+$/, "") : "https://fylune.example";')

  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  shareMod = await import(
    `data:text/javascript;base64,${Buffer.from(transpiled.outputText).toString('base64')}`
  )
})

test('collectShareBundleFiles traverses folders, dedupes messageIds, skips trash, and stops cycles', () => {
  const items = [
    { id: 'fld-1', name: 'Assets', category: 'folder', mimeType: 'inode/directory', sizeBytes: 0, parentId: 'fld-2', trashed: false },
    { id: 'fld-2', name: 'RootKit', category: 'folder', mimeType: 'inode/directory', sizeBytes: 0, parentId: 'fld-1', trashed: false },
    { id: 'msg-1', messageId: 101, name: 'cover.png', category: 'image', mimeType: 'image/png', sizeBytes: 1024, parentId: 'fld-1', trashed: false },
    { id: 'msg-2', messageId: 102, name: 'trashed.txt', category: 'code', mimeType: 'text/plain', sizeBytes: 10, parentId: 'fld-1', trashed: true },
    { id: 'msg-3', messageId: 101, name: 'dup.png', category: 'image', mimeType: 'image/png', sizeBytes: 1024, parentId: null, trashed: false },
  ]

  const result = shareMod.collectShareBundleFiles(items, [items[0], items[4]])
  assert.equal(result.length, 1)
  assert.equal(result[0].id, 101)
  assert.equal(result[0].p, 'Assets')
})

test('encodes and decodes v1 multi-file share bundles and short v2 pointers safely', () => {
  const bundle = {
    v: 1,
    t: 'Release Bundle',
    c: '-1002389124810',
    bt: 's1.abc.def',
    d: 1733320000000,
    f: [
      { id: 10, n: 'demo.mp4', s: 1024000, m: 'video/mp4' },
      { id: 11, n: 'notes.md', s: 512, m: 'text/markdown', p: 'docs' },
    ],
  }

  const built = shareMod.buildPublicShareUrl({ bundle, baseUrl: 'https://share.fylune.test/' })
  const token = built.token
  const decoded = shareMod.decodeShareBundle(token)
  assert.ok(decoded)
  assert.equal(decoded.t, 'Release Bundle')
  assert.equal(decoded.bt, 's1.abc.def')
  assert.equal(decoded.f.length, 2)
  assert.equal(shareMod.decodeShortSharePointer(token), null)

  const shortBuilt = shareMod.buildShortShareUrl({
    pointer: { c: '-1002389124810', m: 9421, bt: 's1.abc.def' },
    baseUrl: 'https://share.fylune.test',
  })
  assert.ok(shortBuilt.token.startsWith('p-'))
  assert.equal(shareMod.decodeShareBundle(shortBuilt.token), null)
  const decodedPtr = shareMod.decodeShortSharePointer(shortBuilt.token)
  assert.deepEqual(decodedPtr, { c: '-1002389124810', m: 9421, bt: 's1.abc.def' })
})

test('extractShareTokenFromLocation supports path, hash, and query routes', () => {
  const sample = 'p-djJ8LTEwMDIzODkxMjQ4MTB8OTQyMQ'
  assert.equal(
    shareMod.extractShareTokenFromLocation({ pathname: `/s/${sample}`, hash: '', search: '' }),
    sample,
  )
  assert.equal(
    shareMod.extractShareTokenFromLocation({ pathname: '/', hash: `#/s/${sample}`, search: '' }),
    sample,
  )
  assert.equal(
    shareMod.extractShareTokenFromLocation({ pathname: '/', hash: '', search: `?s=${sample}` }),
    sample,
  )
  assert.equal(
    shareMod.extractShareTokenFromLocation({ pathname: '/files', hash: '#open=msg-1', search: '' }),
    null,
  )
})
