import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test, { before, beforeEach } from 'node:test'

const cwd = process.cwd()
const require = createRequire(path.join(cwd, 'package.json'))
const ts = require('typescript')

let storeMod

before(async () => {
  const source = fs.readFileSync(path.join(cwd, 'src', 'stores', 'useTransferStore.ts'), 'utf8')
  const zustandUrl = await import.meta.resolve('zustand')
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const rewritten = transpiled.outputText.replace(
    /from\s+['"]zustand['"]/g,
    `from ${JSON.stringify(zustandUrl)}`,
  )
  storeMod = await import(
    `data:text/javascript;base64,${Buffer.from(rewritten).toString('base64')}`
  )
})

beforeEach(() => {
  const s = storeMod.useTransferStore.getState()
  for (const t of [...s.tasks]) {
    s.removeTask(t.id)
  }
})

test('computes weighted aggregate progress and formats browser tab titles cleanly', () => {
  const base = 'Fylune — Personal Cloud Storage'

  assert.equal(storeMod.formatTransferTabTitle([], base), base)

  const singleUpload = [
    { kind: 'upload', label: 'quarterly-report.pdf', status: 'active', bytesDone: 500, bytesTotal: 1000, speedBps: 250 },
  ]
  assert.equal(
    storeMod.formatTransferTabTitle(singleUpload, base),
    `↑ 50% · quarterly-report.pdf — ${base}`,
  )

  const mixedTasks = [
    { kind: 'upload', label: 'a.mp4', status: 'active', bytesDone: 500, bytesTotal: 1000, speedBps: 100 },
    { kind: 'download', label: 'b.zip', status: 'active', bytesDone: 1000, bytesTotal: 3000, speedBps: 200 },
    { kind: 'archive', label: 'old.zip', status: 'done', bytesDone: 5000, bytesTotal: 5000, speedBps: 0 },
  ]
  const agg = storeMod.computeAggregateTransferProgress(mixedTasks)
  assert.equal(agg.activeCount, 2)
  assert.equal(agg.pct, 38)
  assert.equal(agg.speedBps, 300)
  assert.equal(
    storeMod.formatTransferTabTitle(mixedTasks, base),
    `↑↓ 38% (2 transfers) — ${base}`,
  )
})

test('retries individual failed tasks and batch retries without leaving stale error entries', () => {
  const store = storeMod.useTransferStore.getState()
  let retryCalls = 0

  const first = store.addTask({
    kind: 'upload',
    label: 'clip.mp4',
    bytesTotal: 2048,
    onRetry: () => {
      retryCalls += 1
      store.addTask({
        kind: 'upload',
        label: 'clip.mp4',
        bytesTotal: 2048,
      })
    },
  })

  store.failTask(first.id, 'Network timeout')
  let snapshot = storeMod.useTransferStore.getState()
  assert.equal(snapshot.tasks.length, 1)
  assert.equal(snapshot.tasks[0].status, 'error')
  assert.equal(snapshot.tasks[0].error, 'Network timeout')

  snapshot.retryTask(first.id)
  assert.equal(retryCalls, 1)

  snapshot = storeMod.useTransferStore.getState()
  assert.equal(snapshot.tasks.length, 1)
  assert.equal(snapshot.tasks[0].status, 'active')
  assert.notEqual(snapshot.tasks[0].id, first.id)

  // Verify retryAllFailed replays all failed/cancelled tasks that support retry
  const a = snapshot.addTask({
    kind: 'download',
    label: 'doc.pdf',
    bytesTotal: 100,
    onRetry: () => {
      retryCalls += 1
    },
  })
  const b = snapshot.addTask({
    kind: 'archive',
    label: 'bundle.zip',
    bytesTotal: 100,
    onRetry: () => {
      retryCalls += 1
    },
  })
  snapshot.failTask(a.id, 'Reset')
  snapshot.cancelTask(b.id)
  storeMod.useTransferStore.getState().retryAllFailed()
  assert.equal(retryCalls, 3)

  // Clean up remaining active task timers
  storeMod.useTransferStore.getState().clearCompleted()
})
