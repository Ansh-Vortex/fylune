import * as React from 'react'
import { toast } from 'sonner'
import { Archive, FilePlus2, Folder, FolderInput, FolderPlus, Loader2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

function NewFolderDialog() {
  const open = useWorkspaceStore((s) => s.newFolderOpen)
  const setOpen = useWorkspaceStore((s) => s.setNewFolderOpen)
  const createFolder = useWorkspaceStore((s) => s.createFolder)

  const [name, setName] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const handleOpenChange = (next: boolean) => {
    if (!next) setName('')
    setOpen(next)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      await createFolder(name)
      handleOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create folder.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-subtle">
            <FolderPlus className="h-4 w-4" />
          </div>
          <DialogTitle>New Folder</DialogTitle>
          <DialogDescription>
            Synced inside your selected Telegram storage index.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            autoFocus
            placeholder="Folder name (e.g. Backups)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || busy}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create folder
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function NewTextFileDialog() {
  const open = useWorkspaceStore((s) => s.newTextFileOpen)
  const setOpen = useWorkspaceStore((s) => s.setNewTextFileOpen)
  const createTextFile = useWorkspaceStore((s) => s.createTextFile)

  const [name, setName] = React.useState('notes.md')
  const [content, setContent] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setName('notes.md')
      setContent('')
    }
    setOpen(next)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      await createTextFile(name, content)
      handleOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create file.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-subtle">
            <FilePlus2 className="h-4 w-4" />
          </div>
          <DialogTitle>New Text / Code File</DialogTitle>
          <DialogDescription>
            Creates and uploads a UTF-8 document directly to your Telegram storage.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Input
            autoFocus
            placeholder="Filename (e.g. notes.md, script.ts, config.json)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="font-mono text-[12.5px]"
          />
          <textarea
            rows={8}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write file contents..."
            className="w-full rounded-md border border-border bg-background p-3 font-mono text-[12.5px] text-foreground placeholder:text-subtle-foreground focus:border-ring/60 focus:outline-none focus:ring-2 focus:ring-ring/20"
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || busy}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create &amp; upload
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RenameDialog() {
  const renameItemId = useWorkspaceStore((s) => s.renameItemId)
  const setRenameItemId = useWorkspaceStore((s) => s.setRenameItemId)
  const items = useWorkspaceStore((s) => s.items)
  const renameItem = useWorkspaceStore((s) => s.renameItem)

  const target = items.find((i) => i.id === renameItemId) ?? null
  const [draftState, setDraftState] = React.useState<{ id: string; value: string } | null>(null)
  const [busy, setBusy] = React.useState(false)

  const currentValue =
    target && draftState?.id === target.id ? draftState.value : (target?.name ?? '')

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setDraftState(null)
      setRenameItemId(null)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!target || !currentValue.trim()) return
    setBusy(true)
    try {
      await renameItem(target.id, currentValue)
      handleOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to rename item.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Rename {target?.category === 'folder' ? 'Folder' : 'File'}</DialogTitle>
          <DialogDescription>
            Updates the display name inside your synced Fylune index.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            autoFocus
            value={currentValue}
            onChange={(e) => {
              if (target) {
                setDraftState({ id: target.id, value: e.target.value })
              }
            }}
            onFocus={(e) => e.currentTarget.select()}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!currentValue.trim() || busy}>
              Save name
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function MoveItemsDialog() {
  const moveItemIds = useWorkspaceStore((s) => s.moveItemIds)
  const setMoveItemIds = useWorkspaceStore((s) => s.setMoveItemIds)
  const items = useWorkspaceStore((s) => s.items)
  const moveItems = useWorkspaceStore((s) => s.moveItems)

  const [destination, setDestination] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const folders = React.useMemo(() => {
    const blocked = new Set(moveItemIds)
    return items.filter((i) => i.category === 'folder' && !i.trashed && !blocked.has(i.id))
  }, [items, moveItemIds])

  const handleSubmit = async () => {
    setBusy(true)
    try {
      await moveItems(moveItemIds, destination)
      setDestination(null)
      setMoveItemIds([])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to move items.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={moveItemIds.length > 0}
      onOpenChange={(open) => {
        if (!open) {
          setDestination(null)
          setMoveItemIds([])
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-subtle">
            <FolderInput className="h-4 w-4" />
          </div>
          <DialogTitle>
            Move {moveItemIds.length} {moveItemIds.length === 1 ? 'item' : 'items'}
          </DialogTitle>
          <DialogDescription>Select a destination folder in your drive.</DialogDescription>
        </DialogHeader>

        <div className="max-h-60 divide-y divide-border-subtle overflow-y-auto rounded-lg border border-border">
          <button
            type="button"
            onClick={() => setDestination(null)}
            className={cn(
              'flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px] transition-colors cursor-pointer',
              destination === null ? 'bg-accent font-medium text-foreground' : 'hover:bg-accent/50',
            )}
          >
            <Folder className="h-4 w-4 text-muted-foreground" />
            My Files (Root)
          </button>

          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              onClick={() => setDestination(folder.id)}
              className={cn(
                'flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px] transition-colors cursor-pointer',
                destination === folder.id
                  ? 'bg-accent font-medium text-foreground'
                  : 'hover:bg-accent/50',
              )}
            >
              <Folder className="h-4 w-4 text-muted-foreground" />
              <span className="truncate">{folder.name}</span>
            </button>
          ))}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDestination(null)
              setMoveItemIds([])
            }}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={busy}>
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Move here
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CompressArchiveDialog() {
  const compressItemIds = useWorkspaceStore((s) => s.compressItemIds)
  const setCompressItemIds = useWorkspaceStore((s) => s.setCompressItemIds)
  const items = useWorkspaceStore((s) => s.items)
  const compressItemsToZip = useWorkspaceStore((s) => s.compressItemsToZip)

  const selectedItems = React.useMemo(
    () => items.filter((i) => compressItemIds.includes(i.id)),
    [items, compressItemIds],
  )

  const defaultName =
    selectedItems.length === 1
      ? `${selectedItems[0]?.name.replace(/\.[^.]+$/, '') ?? 'archive'}.zip`
      : 'fylune-archive.zip'

  const [archiveDraft, setArchiveDraft] = React.useState<string | null>(null)
  const [level, setLevel] = React.useState<'0' | '6' | '9'>('6')
  const [busy, setBusy] = React.useState(false)

  const effectiveName = archiveDraft ?? defaultName

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedItems.length === 0 || !effectiveName.trim()) return
    setBusy(true)
    try {
      await compressItemsToZip(
        selectedItems,
        effectiveName,
        Number(level) as 0 | 6 | 9,
      )
      setArchiveDraft(null)
      setCompressItemIds([])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to compress selection.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={compressItemIds.length > 0}
      onOpenChange={(open) => {
        if (!open) {
          setArchiveDraft(null)
          setCompressItemIds([])
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-subtle">
            <Archive className="h-4 w-4" />
          </div>
          <DialogTitle>Compress to ZIP Archive</DialogTitle>
          <DialogDescription>
            Packs {selectedItems.length} selected {selectedItems.length === 1 ? 'item' : 'items'}{' '}
            into a ZIP archive and uploads it to the current Telegram folder.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="zip-name" className="block text-[12px] font-medium text-foreground">
              Archive filename
            </label>
            <Input
              id="zip-name"
              autoFocus
              value={effectiveName}
              onChange={(e) => setArchiveDraft(e.target.value)}
              className="font-mono text-[12.5px]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[12px] font-medium text-foreground">
              Compression level
            </label>
            <Select value={level} onValueChange={(v) => setLevel(v as '0' | '6' | '9')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Store (No compression · Fastest)</SelectItem>
                <SelectItem value="6">Normal (Balanced · Default)</SelectItem>
                <SelectItem value="9">Maximum (Smallest size)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setArchiveDraft(null)
                setCompressItemIds([])
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !effectiveName.trim()}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create &amp; Upload ZIP
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeletePermanentDialog() {
  const deletePermanentIds = useWorkspaceStore((s) => s.deletePermanentIds)
  const setDeletePermanentIds = useWorkspaceStore((s) => s.setDeletePermanentIds)
  const deletePermanently = useWorkspaceStore((s) => s.deletePermanently)
  const [busy, setBusy] = React.useState(false)

  const handleConfirm = async (e: React.MouseEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await deletePermanently(deletePermanentIds)
      setDeletePermanentIds([])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete items permanently.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AlertDialog
      open={deletePermanentIds.length > 0}
      onOpenChange={(open) => {
        if (!open) setDeletePermanentIds([])
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete permanently from Telegram?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete {deletePermanentIds.length}{' '}
            {deletePermanentIds.length === 1 ? 'item' : 'items'} (including any nested folder
            files) from your Telegram storage chat. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            onClick={handleConfirm}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Delete permanently
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function FileActionDialogs() {
  return (
    <>
      <NewFolderDialog />
      <NewTextFileDialog />
      <RenameDialog />
      <MoveItemsDialog />
      <CompressArchiveDialog />
      <DeletePermanentDialog />
    </>
  )
}
