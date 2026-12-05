import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test, { before } from 'node:test'

const cwd = process.cwd()
const require = createRequire(path.join(cwd, 'package.json'))
const ts = require('typescript')

let indexMod

function transpileTsToDataUrl(source) {
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  return `data:text/javascript;base64,${Buffer.from(transpiled.outputText).toString('base64')}`
}

before(async () => {
  const typesUrl = transpileTsToDataUrl(
    fs.readFileSync(path.join(cwd, 'src', 'features', 'files', 'types.ts'), 'utf8'),
  )
  const shareConstantsStub = `data:text/javascript;base64,${Buffer.from(
    `export const SHARE_POST_TAG = '#fylune_share_v1';`,
  ).toString('base64')}`

  const source = fs
    .readFileSync(path.join(cwd, 'src', 'lib', 'telegram', 'drive-index.ts'), 'utf8')
    .replace("from '@/features/files/types'", `from '${typesUrl}'`)
    .replace("from '@/lib/files/share-bundle'", `from '${shareConstantsStub}'`)

  indexMod = await import(transpileTsToDataUrl(source))
})

test('parseManifestJson parses #fylune_index_v1 manifests and rejects malformed inputs', () => {
  const validPayload = {
    v: 1,
    folders: [
      {
        id: 'fld-1',
        parentId: null,
        name: 'Backups',
        createdAt: '2026-12-01T00:00:00.000Z',
        modifiedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    overrides: {
      '101': { parentId: 'fld-1', starred: true },
    },
    updatedAt: 1733000000000,
  }

  const parsedTagged = indexMod.parseManifestJson(`#fylune_index_v1\n${JSON.stringify(validPayload)}`)
  assert.ok(parsedTagged)
  assert.equal(parsedTagged.folders.length, 1)
  assert.equal(parsedTagged.overrides['101'].starred, true)

  const parsedRaw = indexMod.parseManifestJson(JSON.stringify(validPayload))
  assert.ok(parsedRaw)
  assert.equal(parsedRaw.updatedAt, 1733000000000)

  assert.equal(indexMod.parseManifestJson(''), null)
  assert.equal(indexMod.parseManifestJson('#fylune_index_v1\nnot json'), null)
  assert.equal(indexMod.parseManifestJson(JSON.stringify({ v: 2, folders: [], overrides: {} })), null)
  assert.equal(indexMod.parseManifestJson(JSON.stringify({ v: 1, folders: [], overrides: [] })), null)
})

test('selectPreferredManifest picks newest timestamp between remote and local cache', () => {
  const older = { v: 1, folders: [], overrides: { '1': { name: 'old.txt' } }, updatedAt: 100 }
  const newer = { v: 1, folders: [], overrides: { '1': { name: 'new.txt' } }, updatedAt: 200 }

  assert.equal(indexMod.selectPreferredManifest(newer, older).overrides['1'].name, 'new.txt')
  assert.equal(indexMod.selectPreferredManifest(older, newer).overrides['1'].name, 'new.txt')
  assert.equal(indexMod.selectPreferredManifest(null, older).overrides['1'].name, 'old.txt')

  const fallback = indexMod.selectPreferredManifest(null, null)
  assert.equal(fallback.v, 1)
  assert.deepEqual(fallback.folders, [])
})

test('parsePublishedShareBundleText validates #fylune_share_v1 text manifests cleanly', () => {
  const validShare = {
    v: 1,
    t: 'Release Assets',
    c: '-1001234567890',
    d: 1733320000000,
    f: [
      { id: 102, n: 'cover.png', s: 2048, m: 'image/png' },
      { id: 105, n: 'index.ts', s: 512, m: 'text/typescript', p: 'src' },
    ],
  }

  const parsed = indexMod.parsePublishedShareBundleText(
    `#fylune_share_v1\n${JSON.stringify(validShare)}`,
  )
  assert.ok(parsed)
  assert.equal(parsed.t, 'Release Assets')
  assert.equal(parsed.f.length, 2)
  assert.equal(parsed.f[1].p, 'src')

  // Rejects invalid version, bad chat ID, or empty file list
  assert.equal(indexMod.parsePublishedShareBundleText('#fylune_share_v1\n{"v":2,"c":"-1001","f":[{"id":1,"n":"a","s":1}]}'), null)
  assert.equal(indexMod.parsePublishedShareBundleText('#fylune_share_v1\n{"v":1,"c":"bad!","f":[{"id":1,"n":"a","s":1}]}'), null)
  assert.equal(indexMod.parsePublishedShareBundleText('#fylune_share_v1\n{"v":1,"c":"-1001","f":[]}'), null)
})

test('applyManifestToMediaEntries applies overrides, folder nesting, trash exclusions, and counts', () => {
  const manifest = {
    v: 1,
    updatedAt: 1733320000000,
    folders: [
      {
        id: 'fld-root',
        parentId: null,
        name: 'Media',
        createdAt: '2026-12-01T00:00:00.000Z',
        modifiedAt: '2026-12-01T00:00:00.000Z',
        starred: true,
      },
      {
        id: 'fld-sub',
        parentId: 'fld-root',
        name: 'Stills',
        createdAt: '2026-12-01T00:00:00.000Z',
        modifiedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    overrides: {
      '10': { parentId: 'fld-root', name: 'hero-renamed.png', starred: true },
      '11': { parentId: 'fld-root', trashed: true },
      '12': { parentId: 'fld-sub', description: 'Raw still capture' },
    },
  }

  const entries = [
    {
      messageId: 10,
      rawName: 'IMG_0010.png',
      mimeType: 'image/png',
      sizeBytes: 4096,
      createdAtIso: '2026-12-01T01:00:00.000Z',
      modifiedAtIso: '2026-12-01T01:00:00.000Z',
    },
    {
      messageId: 11,
      rawName: 'temp.log',
      mimeType: 'text/plain',
      sizeBytes: 128,
      createdAtIso: '2026-12-01T02:00:00.000Z',
      modifiedAtIso: '2026-12-01T02:00:00.000Z',
    },
    {
      messageId: 12,
      rawName: 'shot.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2048,
      createdAtIso: '2026-12-01T03:00:00.000Z',
      modifiedAtIso: '2026-12-01T03:00:00.000Z',
    },
  ]

  const channelItems = indexMod.applyManifestToMediaEntries(entries, { kind: 'channel' }, manifest)
  const rootFolder = channelItems.find((i) => i.id === 'fld-root')
  const subFolder = channelItems.find((i) => i.id === 'fld-sub')
  const heroFile = channelItems.find((i) => i.id === 'msg-10')
  const trashedFile = channelItems.find((i) => i.id === 'msg-11')
  const stillFile = channelItems.find((i) => i.id === 'msg-12')

  // Root folder counts 1 non-trashed subfolder + 1 non-trashed file (excludes trashed msg-11)
  assert.equal(rootFolder.itemCount, 2)
  assert.equal(rootFolder.starred, true)
  assert.equal(subFolder.itemCount, 1)

  assert.equal(heroFile.name, 'hero-renamed.png')
  assert.equal(heroFile.extension, 'png')
  assert.equal(heroFile.category, 'image')
  assert.equal(heroFile.starred, true)
  assert.equal(heroFile.shared, true)

  assert.equal(trashedFile.trashed, true)
  assert.equal(stillFile.description, 'Raw still capture')

  const savedItems = indexMod.applyManifestToMediaEntries(entries, { kind: 'saved' }, manifest)
  assert.equal(savedItems.find((i) => i.id === 'msg-10').shared, false)
})

test('applyManifestToMediaEntries assigns API-uploaded files via #fylune_folder tag cleanly', () => {
  const manifest = {
    v: 1,
    updatedAt: 1733320000000,
    folders: [
      {
        id: 'fld-api',
        parentId: null,
        name: 'API Uploads',
        createdAt: '2026-12-01T00:00:00.000Z',
        modifiedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    overrides: {},
  }

  const items = indexMod.applyManifestToMediaEntries(
    [
      {
        messageId: 77,
        rawName: 'demo.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 9000,
        createdAtIso: '2026-12-05T00:00:00.000Z',
        modifiedAtIso: '2026-12-05T00:00:00.000Z',
        captionText: '#fylune_folder:fld-api\nUploaded from CI pipeline',
      },
      {
        messageId: 78,
        rawName: 'orphan.png',
        mimeType: 'image/png',
        sizeBytes: 1200,
        createdAtIso: '2026-12-05T00:00:00.000Z',
        modifiedAtIso: '2026-12-05T00:00:00.000Z',
        captionText: '#fylune_folder:fld-missing',
      },
    ],
    { kind: 'channel' },
    manifest,
  )

  const apiFolder = items.find((i) => i.id === 'fld-api')
  const demo = items.find((i) => i.id === 'msg-77')
  const orphan = items.find((i) => i.id === 'msg-78')

  assert.equal(apiFolder.itemCount, 1)
  assert.equal(demo.parentId, 'fld-api')
  assert.equal(demo.description, 'Uploaded from CI pipeline')
  assert.equal(orphan.parentId, null)
  assert.equal(orphan.description, undefined)
})
