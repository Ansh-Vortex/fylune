import { create } from 'zustand'

export type TransferKind = 'upload' | 'download' | 'archive'
export type TransferStatus = 'queued' | 'active' | 'done' | 'error' | 'cancelled'

const AUTO_CLEAR_DONE_MS = 12000
const AUTO_CLEAR_CANCELLED_MS = 5000
const AUTO_CLEAR_ERROR_MS = 14000

const autoClearTimers = new Map<string, number>()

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
}

interface TransferState {
  tasks: TransferTask[]
  drawerOpen: boolean

  setDrawerOpen: (open: boolean) => void
  addTask: (params: {
    kind: TransferKind
    label: string
    bytesTotal: number
  }) => { id: string; signal: AbortSignal }
  updateProgress: (id: string, bytesDone: number, bytesTotal?: number) => void
  completeTask: (id: string) => void
  failTask: (id: string, error: string) => void
  cancelTask: (id: string) => void
  removeTask: (id: string) => void
  clearCompleted: () => void
}

let taskSeq = 1

function clearTimer(id: string): void {
  const timer = autoClearTimers.get(id)
  if (timer !== undefined) {
    window.clearTimeout(timer)
    autoClearTimers.delete(id)
  }
}

export const useTransferStore = create<TransferState>((set, get) => {
  const scheduleAutoRemove = (id: string, delayMs: number) => {
    clearTimer(id)
    const timer = window.setTimeout(() => {
      autoClearTimers.delete(id)
      get().removeTask(id)
    }, delayMs)
    autoClearTimers.set(id, timer)
  }

  return {
    tasks: [],
    drawerOpen: false,

    setDrawerOpen: (drawerOpen) => set({ drawerOpen }),

    addTask: ({ kind, label, bytesTotal }) => {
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
      set((state) => ({
        tasks: state.tasks.map((task) => {
          if (task.id !== id) return task
          wasAborted = task.abortController.signal.aborted
          return {
            ...task,
            status: wasAborted ? 'cancelled' : 'error',
            error: wasAborted ? undefined : error,
            speedBps: 0,
          }
        }),
      }))
      scheduleAutoRemove(id, wasAborted ? AUTO_CLEAR_CANCELLED_MS : AUTO_CLEAR_ERROR_MS)
    },

    cancelTask: (id) => {
      const target = get().tasks.find((t) => t.id === id)
      target?.abortController.abort()
      set((state) => ({
        tasks: state.tasks.map((task) =>
          task.id === id ? { ...task, status: 'cancelled', speedBps: 0 } : task,
        ),
      }))
      scheduleAutoRemove(id, AUTO_CLEAR_CANCELLED_MS)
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
