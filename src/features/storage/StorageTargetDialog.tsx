import * as React from 'react'
import {
  Bookmark,
  Check,
  Loader2,
  Megaphone,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { StorageTarget, StorageTargetKind } from '@/lib/storage/idb-vault'
import {
  createPrivateStorageChannel,
  listAvailableStorageTargets,
  SAVED_MESSAGES_DIALOG,
  toStorageTarget,
  type AvailableStorageDialog,
} from '@/lib/telegram/storage-target-service'
import { mapTelegramError } from '@/lib/telegram/errors'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

function TargetKindIcon({ kind }: { kind: StorageTargetKind }) {
  if (kind === 'saved') return <Bookmark className="h-4 w-4" />
  if (kind === 'channel') return <Megaphone className="h-4 w-4" />
  if (kind === 'group' || kind === 'supergroup') return <Users className="h-4 w-4" />
  return <MessageSquare className="h-4 w-4" />
}

interface StorageTargetPickerBodyProps {
  onSelected: (target: StorageTarget) => Promise<void>
}

export function StorageTargetPickerBody({ onSelected }: StorageTargetPickerBodyProps) {
  const currentTarget = useAuthStore((s) => s.storageTarget)
  const [targets, setTargets] = React.useState<AvailableStorageDialog[]>([SAVED_MESSAGES_DIALOG])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [search, setSearch] = React.useState('')
  const [kindFilter, setKindFilter] = React.useState<'all' | StorageTargetKind>('all')
  const [creatingChannel, setCreatingChannel] = React.useState(false)
  const [channelTitle, setChannelTitle] = React.useState('Fylune Cloud Drive')
  const [submitting, setSubmitting] = React.useState(false)
  const loadGenRef = React.useRef(0)

  const loadTargets = React.useCallback(async (forceRefresh = false) => {
    const gen = ++loadGenRef.current
    setLoading(true)
    setError(null)
    try {
      const list = await listAvailableStorageTargets({
        forceRefresh,
        onProgress: (partial) => {
          if (gen === loadGenRef.current) setTargets(partial)
        },
      })
      if (gen !== loadGenRef.current) return
      setTargets(list)
    } catch (err) {
      if (gen !== loadGenRef.current) return
      setError(mapTelegramError(err).message)
    } finally {
      if (gen === loadGenRef.current) setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    const gen = ++loadGenRef.current
    listAvailableStorageTargets({
      onProgress: (partial) => {
        if (gen === loadGenRef.current) setTargets(partial)
      },
    })
      .then((list) => {
        if (gen !== loadGenRef.current) return
        setTargets(list)
        setError(null)
      })
      .catch((err) => {
        if (gen !== loadGenRef.current) return
        setError(mapTelegramError(err).message)
      })
      .finally(() => {
        if (gen === loadGenRef.current) setLoading(false)
      })
    return () => {
      loadGenRef.current += 1
    }
  }, [])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return targets.filter((t) => {
      if (kindFilter !== 'all') {
        if (kindFilter === 'group') {
          if (t.kind !== 'group' && t.kind !== 'supergroup') return false
        } else if (t.kind !== kindFilter) {
          return false
        }
      }
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          (t.username?.toLowerCase().includes(q) ?? false) ||
          t.subtitle.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [targets, search, kindFilter])

  const handleSelect = async (dialog: AvailableStorageDialog) => {
    if (!dialog.canPost) {
      toast.error('You do not have permission to post files in this channel.')
      return
    }
    setSubmitting(true)
    try {
      await onSelected(toStorageTarget(dialog))
    } catch (err) {
      toast.error(mapTelegramError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!channelTitle.trim()) return
    setSubmitting(true)
    try {
      const target = await createPrivateStorageChannel(channelTitle)
      toast.success(`Created private channel "${target.title}"`)
      await onSelected(target)
    } catch (err) {
      toast.error(mapTelegramError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Create Private Channel quick card */}
      {!creatingChannel ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-subtle p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-foreground">
              Need a dedicated private cloud channel?
            </p>
            <p className="text-[12px] text-muted-foreground">
              Create a new private Telegram channel solely for your Fylune files.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCreatingChannel(true)}
            className="shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Private Channel
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleCreateChannel}
          className="flex flex-col gap-2 rounded-lg border border-border bg-surface-subtle p-3 sm:flex-row sm:items-center"
        >
          <Input
            autoFocus
            value={channelTitle}
            onChange={(e) => setChannelTitle(e.target.value)}
            placeholder="Channel name (e.g. Fylune Cloud Drive)"
            className="flex-1"
          />
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCreatingChannel(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting || !channelTitle.trim()}>
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create &amp; Use
            </Button>
          </div>
        </form>
      )}

      {/* Search & filter row */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search Saved Messages, channels, groups, or chats..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'saved', label: 'Saved' },
              { id: 'channel', label: 'Channels' },
              { id: 'group', label: 'Groups' },
              { id: 'chat', label: 'Chats' },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setKindFilter(pill.id)}
              className={cn(
                'rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors cursor-pointer',
                kindFilter === pill.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              {pill.label}
            </button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Refresh chats"
            onClick={() => void loadTargets(true)}
            disabled={loading}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {/* Inline status / retry bar so Saved Messages remains immediately usable */}
      {loading ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-subtle/60 px-3 py-1.5 text-[12px] text-muted-foreground">
          <span className="flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Syncing your channels &amp; groups… (Saved Messages is ready below)
          </span>
        </div>
      ) : error ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          <span className="min-w-0 truncate">{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadTargets(true)}
            className="shrink-0"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </Button>
        </div>
      ) : null}

      {/* Target list */}
      <div className="max-h-[320px] overflow-y-auto rounded-lg border border-border bg-background divide-y divide-border-subtle">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-muted-foreground">
            {loading ? 'Searching loaded chats…' : 'No matching chats or channels found.'}
          </div>
        ) : (
          filtered.map((dialog) => {
            const isSelected = currentTarget?.peerId === dialog.peerId
            return (
              <button
                key={String(dialog.peerId)}
                type="button"
                disabled={submitting || !dialog.canPost}
                onClick={() => void handleSelect(dialog)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                  isSelected ? 'bg-accent/70' : 'hover:bg-accent/50',
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-subtle text-foreground">
                    <TargetKindIcon kind={dialog.kind} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13px] font-medium text-foreground">
                        {dialog.title}
                      </span>
                      {dialog.kind === 'saved' && (
                        <Badge variant="outline" className="text-[10px]">
                          Recommended
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-[11.5px] text-muted-foreground">
                      {dialog.subtitle}
                    </p>
                  </div>
                </div>

                {isSelected && <Check className="h-4 w-4 shrink-0 text-foreground" />}
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}

export function StorageTargetDialog() {
  const open = useWorkspaceStore((s) => s.targetPickerOpen)
  const setOpen = useWorkspaceStore((s) => s.setTargetPickerOpen)
  const syncDrive = useWorkspaceStore((s) => s.syncDrive)
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace)
  const setStorageTarget = useAuthStore((s) => s.setStorageTarget)

  const handleSelected = async (target: StorageTarget) => {
    resetWorkspace()
    await setStorageTarget(target)
    setOpen(false)
    toast.success(`Storage target switched to "${target.title}"`)
    await syncDrive(target)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Choose Telegram Storage Location</DialogTitle>
          <DialogDescription>
            Select where Fylune stores and indexes your files. You can switch between Saved
            Messages, a channel, group, or chat anytime in Settings.
          </DialogDescription>
        </DialogHeader>

        <StorageTargetPickerBody onSelected={handleSelected} />
      </DialogContent>
    </Dialog>
  )
}
