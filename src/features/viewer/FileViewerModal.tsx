import * as React from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileQuestion,
  Loader2,
  Share2,
  Sparkles,
  Star,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  formatCategoryLabel,
  isEditableTextItem,
  isSupportedArchiveItem,
  type DriveItem,
} from '@/features/files/types'
import { downloadDriveItemBytes } from '@/lib/telegram/drive-service'
import { mapTelegramError } from '@/lib/telegram/errors'
import { cn, formatBytes } from '@/lib/utils'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { ArchiveExplorer } from './ArchiveExplorer'
import { AudioPlayer } from './AudioPlayer'
import { FileAiDrawer } from './FileAiDrawer'
import { ImageLightbox } from './ImageLightbox'
import { PdfViewer } from './PdfViewer'
import { TextCodeViewer } from './TextCodeViewer'
import { VideoPlayer } from './VideoPlayer'

interface LoadedMedia {
  itemId: string
  bytes: Uint8Array
  objectUrl: string
}

export function FileViewerModal() {
  const viewerItemId = useWorkspaceStore((s) => s.viewerItemId)
  const openViewer = useWorkspaceStore((s) => s.openViewer)
  const items = useWorkspaceStore((s) => s.items)
  const downloadItem = useWorkspaceStore((s) => s.downloadItem)
  const toggleStar = useWorkspaceStore((s) => s.toggleStar)
  const saveEditedTextFile = useWorkspaceStore((s) => s.saveEditedTextFile)
  const setHostItemId = useWorkspaceStore((s) => s.setHostItemId)
  const [aiDrawerOpen, setAiDrawerOpen] = React.useState(false)

  const item = React.useMemo(
    () => items.find((i) => i.id === viewerItemId) ?? null,
    [items, viewerItemId],
  )

  const siblingFiles = React.useMemo(() => {
    if (!item) return []
    return items.filter(
      (i) =>
        i.category !== 'folder' &&
        !i.trashed &&
        i.parentId === item.parentId,
    )
  }, [items, item])

  const currentIndex = item ? siblingFiles.findIndex((s) => s.id === item.id) : -1
  const prevItem: DriveItem | null =
    currentIndex > 0 ? (siblingFiles[currentIndex - 1] ?? null) : null
  const nextItem: DriveItem | null =
    currentIndex >= 0 && currentIndex < siblingFiles.length - 1
      ? (siblingFiles[currentIndex + 1] ?? null)
      : null

  const [loaded, setLoaded] = React.useState<LoadedMedia | null>(null)
  const [loadingProgress, setLoadingProgress] = React.useState<{
    itemId: string
    done: number
    total: number
  } | null>(null)
  const [errorState, setErrorState] = React.useState<{ itemId: string; message: string } | null>(
    null,
  )

  const itemId = item?.id ?? null
  const itemMessageId = item?.messageId
  const itemMimeType = item?.mimeType ?? 'application/octet-stream'
  const itemSizeBytes = item?.sizeBytes ?? 0

  React.useEffect(() => {
    if (!itemId || !itemMessageId) return

    const controller = new AbortController()
    let createdObjectUrl: string | null = null
    const spinnerTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        setLoadingProgress((prev) =>
          prev?.itemId === itemId ? prev : { itemId, done: 0, total: itemSizeBytes },
        )
      }
    }, 60)

    const blobMime =
      item?.extension === 'pdf' ? 'application/pdf' : itemMimeType

    void downloadDriveItemBytes({
      messageId: itemMessageId,
      onProgress: (done, total) => {
        if (!controller.signal.aborted && done < total) {
          window.clearTimeout(spinnerTimer)
          setLoadingProgress({ itemId, done, total })
        }
      },
      abortSignal: controller.signal,
    })
      .then((bytes) => {
        window.clearTimeout(spinnerTimer)
        if (controller.signal.aborted) return
        createdObjectUrl = URL.createObjectURL(
          new Blob([new Uint8Array(bytes)], { type: blobMime }),
        )
        setLoaded({ itemId, bytes, objectUrl: createdObjectUrl })
        setErrorState(null)
        setLoadingProgress(null)
      })
      .catch((err) => {
        window.clearTimeout(spinnerTimer)
        if (controller.signal.aborted) return
        setErrorState({ itemId, message: mapTelegramError(err).message })
        setLoadingProgress(null)
      })

    return () => {
      window.clearTimeout(spinnerTimer)
      controller.abort()
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl)
      }
    }
  }, [item?.extension, itemId, itemMessageId, itemMimeType, itemSizeBytes])

  // Keyboard Prev/Next file navigation (Alt + ArrowLeft / Alt + ArrowRight) without conflicting with VideoPlayer seeking
  React.useEffect(() => {
    if (!item) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return
      if (e.key === 'ArrowLeft' && prevItem) {
        e.preventDefault()
        openViewer(prevItem.id)
      } else if (e.key === 'ArrowRight' && nextItem) {
        e.preventDefault()
        openViewer(nextItem.id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [item, nextItem, openViewer, prevItem])

  const isCurrentLoaded = Boolean(item && loaded && loaded.itemId === item.id)
  const error = item && errorState?.itemId === item.id ? errorState.message : null
  const activeProgress =
    item && loadingProgress?.itemId === item.id && !isCurrentLoaded && !error
      ? loadingProgress
      : null

  const pct =
    activeProgress && activeProgress.total > 0
      ? Math.min(100, Math.round((activeProgress.done / activeProgress.total) * 100))
      : 0

  const renderContent = () => {
    if (!item) return null

    if (activeProgress && !isCurrentLoaded) {
      return (
        <div className="flex flex-col items-center justify-center rounded-lg border border-border-subtle bg-surface-subtle py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-foreground" />
          <p className="mt-3 text-[13.5px] font-medium text-foreground">
            Fetching from Telegram…
          </p>
          <div className="mt-3 h-1.5 w-56 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-[11.5px] tabular-nums text-muted-foreground">
            {formatBytes(activeProgress.done)} / {formatBytes(activeProgress.total || item.sizeBytes)}
          </p>
        </div>
      )
    }

    if (error) {
      return (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-8 text-center">
          <p className="text-[13.5px] font-medium text-destructive">{error}</p>
        </div>
      )
    }

    if (!isCurrentLoaded || !loaded) return null

    if (item.category === 'video') {
      return <VideoPlayer key={item.id} src={loaded.objectUrl} title={item.name} />
    }

    if (item.category === 'image') {
      return <ImageLightbox key={item.id} src={loaded.objectUrl} alt={item.name} />
    }

    if (item.category === 'audio') {
      return <AudioPlayer key={item.id} src={loaded.objectUrl} title={item.name} />
    }

    if (item.extension === 'pdf' || item.mimeType === 'application/pdf') {
      return (
        <PdfViewer
          key={item.id}
          src={loaded.objectUrl}
          title={item.name}
          onDownload={() => void downloadItem(item)}
        />
      )
    }

    if (isSupportedArchiveItem(item)) {
      return (
        <ArchiveExplorer
          key={item.id}
          bytes={loaded.bytes}
          fileName={item.name}
          parentId={item.parentId}
        />
      )
    }

    if (isEditableTextItem(item)) {
      const decoded = new TextDecoder().decode(loaded.bytes)
      return (
        <TextCodeViewer
          key={item.id}
          initialText={decoded}
          fileName={item.name}
          canEdit
          onSaveToTelegram={(next) => saveEditedTextFile(item, next)}
        />
      )
    }

    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-border-subtle bg-surface-subtle py-14 text-center">
        <FileQuestion className="h-8 w-8 text-muted-foreground" />
        <p className="mt-3 text-[14px] font-medium text-foreground">
          No inline preview available for .{item.extension ?? 'binary'}
        </p>
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          Download the file locally or inspect its SHA-256 checksum in the Details panel.
        </p>
        <Button type="button" size="sm" className="mt-4" onClick={() => void downloadItem(item)}>
          <Download className="h-3.5 w-3.5" />
          Download ({formatBytes(item.sizeBytes)})
        </Button>
      </div>
    )
  }

  return (
    <Dialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) {
          setAiDrawerOpen(false)
          setLoaded(null)
          openViewer(null)
        }
      }}
    >
      <DialogContent className="max-w-4xl gap-4 p-4 sm:p-5">
        <DialogHeader className="pr-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <DialogTitle className="truncate text-[15px]">
                {item?.name ?? 'File Preview'}
              </DialogTitle>
              <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px]">
                {item && (
                  <>
                    <Badge variant="outline" className="font-mono text-[10.5px]">
                      {formatCategoryLabel(item.category, item.extension)}
                    </Badge>
                    <span className="font-mono tabular-nums">
                      {formatBytes(item.sizeBytes)}
                    </span>
                    {item.width && item.height && (
                      <span className="font-mono tabular-nums">
                        {item.width}×{item.height}
                      </span>
                    )}
                  </>
                )}
              </DialogDescription>
            </div>

            {item && (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  title="Previous file (Alt + ←)"
                  aria-label="Previous file"
                  disabled={!prevItem}
                  onClick={() => prevItem && openViewer(prevItem.id)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  title="Next file (Alt + →)"
                  aria-label="Next file"
                  disabled={!nextItem}
                  onClick={() => nextItem && openViewer(nextItem.id)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                {item.messageId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    title="Share link"
                    aria-label="Share link"
                    onClick={() => {
                      const targetId = item.id
                      openViewer(null)
                      window.setTimeout(() => setHostItemId(targetId), 20)
                    }}
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label={item.starred ? 'Remove from Starred' : 'Add to Starred'}
                  onClick={() => void toggleStar(item.id)}
                >
                  <Star
                    className={cn(
                      'h-3.5 w-3.5',
                      item.starred && 'fill-amber-500 text-amber-500',
                    )}
                  />
                </Button>
                {item.messageId && (
                  <Button
                    type="button"
                    variant={aiDrawerOpen ? 'default' : 'outline'}
                    size="sm"
                    data-testid="viewer-ask-ai-btn"
                    onClick={() => setAiDrawerOpen((prev) => !prev)}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Ask AI
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void downloadItem(item)}
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </Button>
              </div>
            )}
          </div>
        </DialogHeader>

        {aiDrawerOpen && item && (
          <FileAiDrawer
            key={`ai-${item.id}`}
            item={item}
            bytes={isCurrentLoaded && loaded ? loaded.bytes : undefined}
            onClose={() => setAiDrawerOpen(false)}
          />
        )}

        {renderContent()}
      </DialogContent>
    </Dialog>
  )
}
