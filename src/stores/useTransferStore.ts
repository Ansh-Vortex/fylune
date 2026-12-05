import { create } from 'zustand'

export type TransferKind = 'upload' | 'download' | 'archive'
export type TransferStatus = 'queued' | 'active' | 'done' | 'error' | 'cancelled'

const AUTO_CLEAR_DONE_MS = 12000
const AUTO_CLEAR_CANCELLED_MS = 5000
const AUTO_CLEAR_ERROR_MS = 14000

const autoClearTimers = new Map<string, ReturnType<typeof setTimeout>>()

export interface TransferTask {
  id: string
  kind: TransferKind
  label: string
  bytesDone: number
  bytesTotal: number
  speedBps: number
  status: TransferStatus
  error?: string
  startedAt: number
  abortController: AbortController
  onRetry?: () => Promise<unknown> | void
}

export interface AggregateTransferProgress {
  activeCount: number
  failedCount: number
  bytesDone: number
  bytesTotal: number
  pct: number
  speedBps: number
  dominantKind: TransferKind | 'mixed' | null
}

export function computeAggregateTransferProgress(
  tasks: ReadonlyArray<Pick<TransferTask, 'kind' | 'status' | 'bytesDone' | 'bytesTotal' | 'speedBps'>>,
): AggregateTransferProgress {
  let activeCount = 0
  let failedCount = 0
  let bytesDone = 0
  let bytesTotal = 0
  let speedBps = 0
  const kinds = new Set<TransferKind>()

  for (const task of tasks) {
    if (task.status === 'error' || task.status === 'cancelled') {
      failedCount += 1
      continue
    }
    if (task.status !== 'active' && task.status !== 'queued') continue

    activeCount += 1
    kinds.add(task.kind)
    const safeTotal = Math.max(0, task.bytesTotal)
    const safeDone = safeTotal > 0 ? Math.min(safeTotal, Math.max(0, task.bytesDone)) : Math.max(0, task.bytesDone)
    bytesDone += safeDone
    bytesTotal += safeTotal
    speedBps += Math.max(0, task.speedBps)
  }

  const pct =
    activeCount > 0 && bytesTotal > 0
      ? Math.min(100, Math.round((bytesDone / bytesTotal) * 100))
      : 0

  let dominantKind: TransferKind | 'mixed' | null = null
  if (kinds.size === 1) {
    dominantKind = kinds.values().next().value ?? null
  } else if (kinds.size > 1) {
    dominantKind = 'mixed'
  }

  return {
    activeCount,
    failedCount,
    bytesDone,
    bytesTotal,
    pct,
    speedBps,
    dominantKind,
  }
}

export function formatTransferTabTitle(
  tasks: ReadonlyArray<Pick<TransferTask, 'kind' | 'label' | 'status' | 'bytesDone' | 'bytesTotal' | 'speedBps'>>,
  baseTitle: string,
): string {
  const agg = computeAggregateTransferProgress(tasks)
  if (agg.activeCount === 0) return baseTitle

  const glyph =
    agg.dominantKind === 'upload'
      ? '↑'
      : agg.dominantKind === 'download'
        ? '↓'
        : agg.dominantKind === 'archive'
          ? '⟳'
          : '↑↓'

  if (agg.activeCount === 1) {
    const active = tasks.find((t) => t.status === 'active' || t.status === 'queued')
    const shortLabel = active
      ? active.label.length > 28
        ? `${active.label.slice(0, 25)}…`
        : active.label
      : 'Transfer'
    return `${glyph} ${agg.pct}% · ${shortLabel} - ${baseTitle}`
  }

  return `${glyph} ${agg.pct}% (${agg.activeCount} transfers) - ${baseTitle}`
}

interface TransferState {
  tasks: TransferTask[]
  drawerOpen: boolean

  setDrawerOpen: (open: boolean) => void
  addTask: (params: {
    kind: TransferKind
    label: string
    bytesTotal: number
    onRetry?: () => Promise<unknown> | void
  }) => { id: string; signal: AbortSignal }
  updateProgress: (id: string, bytesDone: number, bytesTotal?: number) => void
  completeTask: (id: string) => void
  failTask: (id: string, error: string) => void
  cancelTask: (id: string) => void
  retryTask: (id: string) => void
  retryAllFailed: () => void
  removeTask: (id: string) => void
  clearCompleted: () => void
}

let taskSeq = 1

function clearTimer(id: string): void {
  const timer = autoClearTimers.get(id)
  if (timer !== undefined) {
    globalThis.clearTimeout(timer)
    autoClearTimers.delete(id)
  }
}

export const useTransferStore = create<TransferState>((set, get) => {
  const scheduleAutoRemove = (id: string, delayMs: number) => {
    clearTimer(id)
    const timer = globalThis.setTimeout(() => {
      autoClearTimers.delete(id)
      get().removeTask(id)
    }, delayMs)
    autoClearTimers.set(id, timer)
  }

  return {
    tasks: [],
    drawerOpen: false,

    setDrawerOpen: (drawerOpen) => set({ drawerOpen }),

    addTask: ({ kind, label, bytesTotal, onRetry }) => {
      const id = `xfer-${Date.now()}-${taskSeq++}`
      const controller = new AbortController()
      const task: TransferTask = {
        id,
        kind,
        label,
        bytesDone: 0,
        bytesTotal,
        speedBps: 0,
        status: 'active',
        startedAt: Date.now(),
        abortController: controller,
        onRetry,
      }
      set((state) => {
        const nextTasks = [task, ...state.tasks]
        if (nextTasks.length > 40) {
          const evicted = nextTasks.slice(40)
          for (const stale of evicted) {
            clearTimer(stale.id)
            if (stale.status === 'active' || stale.status === 'queued') {
              stale.abortController.abort()
            }
          }
        }
        return {
          tasks: nextTasks.slice(0, 40),
          drawerOpen: true,
        }
      })
      return { id, signal: controller.signal }
    },

    updateProgress: (id, bytesDone, bytesTotal) => {
      set((state) => ({
        tasks: state.tasks.map((task) => {
          if (task.id !== id) return task
          const elapsedSec = Math.max(0.2, (Date.now() - task.startedAt) / 1000)
          const speedBps = Math.round(bytesDone / elapsedSec)
          return {
            ...task,
            bytesDone,
            bytesTotal:
              bytesTotal && Number.isFinite(bytesTotal) && bytesTotal > 0
                ? bytesTotal
                : task.bytesTotal,
            speedBps,
          }
        }),
      }))
    },

    completeTask: (id) => {
      set((state) => ({
        tasks: state.tasks.map((task) =>
          task.id === id
            ? {
                ...task,
                status: 'done',
                bytesDone: task.bytesTotal || task.bytesDone,
                speedBps: 0,
              }
            : task,
        ),
      }))
      scheduleAutoRemove(id, AUTO_CLEAR_DONE_MS)
    },

    failTask: (id, error) => {
      let wasAborted = false
      let hasRetry = false
      set((state) => ({
        tasks: state.tasks.map((task) => {
          if (task.id !== id) return task
          wasAborted = task.abortController.signal.aborted
          hasRetry = Boolean(task.onRetry)
          return {
            ...task,
            status: wasAborted ? 'cancelled' : 'error',
            error: wasAborted ? undefined : error,
            speedBps: 0,
          }
        }),
      }))
      // Keep retryable failures visible until the user clicks Retry, Dismiss, or Clear
      if (!hasRetry) {
        scheduleAutoRemove(id, wasAborted ? AUTO_CLEAR_CANCELLED_MS : AUTO_CLEAR_ERROR_MS)
      }
    },

    cancelTask: (id) => {
      const target = get().tasks.find((t) => t.id === id)
      target?.abortController.abort()
      set((state) => ({
        tasks: state.tasks.map((task) =>
          task.id === id ? { ...task, status: 'cancelled', speedBps: 0 } : task,
        ),
      }))
      if (!target?.onRetry) {
        scheduleAutoRemove(id, AUTO_CLEAR_CANCELLED_MS)
      }
    },

    retryTask: (id) => {
      const target = get().tasks.find((t) => t.id === id)
      if (!target?.onRetry) return
      const retryFn = target.onRetry
      get().removeTask(id)
      void Promise.resolve(retryFn()).catch(() => undefined)
    },

    retryAllFailed: () => {
      const retryables = get().tasks.filter(
        (t) => (t.status === 'error' || t.status === 'cancelled') && Boolean(t.onRetry),
      )
      for (const task of retryables) {
        get().retryTask(task.id)
      }
    },

    removeTask: (id) => {
      clearTimer(id)
      set((state) => ({
        tasks: state.tasks.filter((task) => task.id !== id),
      }))
    },

    clearCompleted: () => {
      for (const task of get().tasks) {
        if (task.status !== 'active' && task.status !== 'queued') {
          clearTimer(task.id)
        }
      }
      set((state) => ({
        tasks: state.tasks.filter((task) => task.status === 'active' || task.status === 'queued'),
      }))
    },
  }
})
