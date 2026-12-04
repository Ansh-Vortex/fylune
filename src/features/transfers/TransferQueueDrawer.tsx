import {
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Upload,
  X,
  XCircle,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Button } from '@/components/ui/button'
import { cn, formatBytes } from '@/lib/utils'
import { useTransferStore } from '@/stores/useTransferStore'

export function TransferQueueDrawer() {
  const tasks = useTransferStore((s) => s.tasks)
  const drawerOpen = useTransferStore((s) => s.drawerOpen)
  const setDrawerOpen = useTransferStore((s) => s.setDrawerOpen)
  const cancelTask = useTransferStore((s) => s.cancelTask)
  const clearCompleted = useTransferStore((s) => s.clearCompleted)

  if (tasks.length === 0) return null

  const activeCount = tasks.filter((t) => t.status === 'active' || t.status === 'queued').length

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-surface-subtle px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setDrawerOpen(!drawerOpen)}
          className="flex flex-1 items-center gap-2 text-left text-[12.5px] font-medium text-foreground cursor-pointer"
        >
          {activeCount > 0 ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-foreground" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          )}
          <span>
            {activeCount > 0
              ? `${activeCount} active ${activeCount === 1 ? 'transfer' : 'transfers'}`
              : `${tasks.length} ${tasks.length === 1 ? 'transfer' : 'transfers'} finished`}
          </span>
          {drawerOpen ? (
            <ChevronDown className="ml-auto h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronUp className="ml-auto h-3.5 w-3.5 text-muted-foreground" />
          )}
        </button>

        {activeCount === 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearCompleted}
            className="h-6 px-2 text-[11px]"
          >
            Clear
          </Button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {drawerOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="max-h-64 divide-y divide-border-subtle overflow-y-auto"
          >
            {tasks.map((task) => {
              const pct =
                task.bytesTotal > 0
                  ? Math.min(100, Math.round((task.bytesDone / task.bytesTotal) * 100))
                  : task.status === 'done'
                    ? 100
                    : 0

              const KindIcon =
                task.kind === 'upload' ? Upload : task.kind === 'download' ? Download : Archive

              return (
                <div key={task.id} className="space-y-1.5 px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <KindIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate text-[12.5px] font-medium text-foreground">
                        {task.label}
                      </span>
                    </div>

                    {task.status === 'active' || task.status === 'queued' ? (
                      <button
                        type="button"
                        onClick={() => cancelTask(task.id)}
                        aria-label={`Cancel ${task.label}`}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : task.status === 'done' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                    )}
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full transition-all duration-150',
                        task.status === 'error' || task.status === 'cancelled'
                          ? 'bg-destructive'
                          : task.status === 'done'
                            ? 'bg-emerald-600 dark:bg-emerald-400'
                            : 'bg-primary',
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                    <span className="min-w-0 truncate">
                      {task.status === 'error'
                        ? task.error ?? 'Failed'
                        : task.status === 'cancelled'
                          ? 'Cancelled'
                          : `${formatBytes(task.bytesDone)} / ${formatBytes(task.bytesTotal)}`}
                    </span>
                    <span className="shrink-0">
                      {task.status === 'active' && task.speedBps > 0
                        ? `${formatBytes(task.speedBps)}/s · ${pct}%`
                        : `${pct}%`}
                    </span>
                  </div>
                </div>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
