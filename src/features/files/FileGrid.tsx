import * as React from 'react'
import { MoreHorizontal, Play, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  isInternalDriveDrag,
  parseDraggedItemIds,
  startDriveItemDrag,
} from '@/lib/files/drag-utils'
import { cn, formatBytes, formatRelativeDate } from '@/lib/utils'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { FileIcon } from './FileIcon'
import { FileItemMenu } from './FileItemMenu'
import { formatCategoryLabel, type DriveItem } from './types'

interface FileGridProps {
  items: DriveItem[]
}

const PREVIEW_TINTS: Record<DriveItem['category'], string> = {
  folder: 'bg-amber-500/[0.06]',
  document: 'bg-blue-500/[0.06]',
  spreadsheet: 'bg-emerald-500/[0.06]',
  presentation: 'bg-orange-500/[0.06]',
  image: 'bg-indigo-500/[0.06]',
  video: 'bg-rose-500/[0.06]',
  audio: 'bg-cyan-500/[0.06]',
  archive: 'bg-violet-500/[0.06]',
  code: 'bg-teal-500/[0.06]',
  other: 'bg-surface-subtle/90',
}

function formatDurationBadge(secs: number): string {
  const mins = Math.floor(secs / 60)
  const rem = Math.floor(secs % 60)
  return `${mins}:${String(rem).padStart(2, '0')}`
}

export function FileGrid({ items }: FileGridProps) {
  const selectedIds = useWorkspaceStore((s) => s.selectedIds)
  const clipboard = useWorkspaceStore((s) => s.clipboard)
  const toggleSelect = useWorkspaceStore((s) => s.toggleSelect)
  const selectRange = useWorkspaceStore((s) => s.selectRange)
  const selectOnly = useWorkspaceStore((s) => s.selectOnly)
  const openFolder = useWorkspaceStore((s) => s.openFolder)
  const openViewer = useWorkspaceStore((s) => s.openViewer)
  const toggleStar = useWorkspaceStore((s) => s.toggleStar)
  const moveItems = useWorkspaceStore((s) => s.moveItems)

  const [dropTargetId, setDropTargetId] = React.useState<string | null>(null)
  const allIds = React.useMemo(() => items.map((item) => item.id), [items])

  const openItem = (item: DriveItem) => {
    if (item.category === 'folder' && !item.trashed) {
      openFolder(item.id)
    } else if (item.category !== 'folder') {
      openViewer(item.id)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((item) => {
        const isSelected = selectedIds.includes(item.id)
        const isFolder = item.category === 'folder'
        const isCut = clipboard?.mode === 'cut' && clipboard.itemIds.includes(item.id)
        const isFolderTarget = isFolder && !item.trashed
        const isDropHighlight = dropTargetId === item.id

        return (
          <ContextMenu key={item.id}>
            <ContextMenuTrigger asChild>
              <div
                role="button"
                tabIndex={0}
                draggable={!item.trashed}
                onDragStart={(e) => {
                  if (item.trashed) return
                  startDriveItemDrag(e, item.id, selectedIds)
                }}
                onDragOver={(e) => {
                  if (!isFolderTarget || !isInternalDriveDrag(e)) return
                  e.preventDefault()
                  e.stopPropagation()
                  e.dataTransfer.dropEffect = 'move'
                  if (dropTargetId !== item.id) setDropTargetId(item.id)
                }}
                onDragLeave={(e) => {
                  if (
                    e.relatedTarget instanceof Node &&
                    e.currentTarget.contains(e.relatedTarget)
                  ) {
                    return
                  }
                  if (dropTargetId === item.id) setDropTargetId(null)
                }}
                onDrop={(e) => {
                  if (!isFolderTarget || !isInternalDriveDrag(e)) return
                  e.preventDefault()
                  e.stopPropagation()
                  setDropTargetId(null)
                  const ids = parseDraggedItemIds(e)
                  if (ids.length > 0 && !ids.includes(item.id)) {
                    void moveItems(ids, item.id)
                  }
                }}
                onClick={(e) => {
                  if (e.shiftKey) {
                    e.preventDefault()
                    selectRange(allIds, item.id, e.metaKey || e.ctrlKey)
                  } else if (e.metaKey || e.ctrlKey) {
                    toggleSelect(item.id)
                  } else {
                    selectOnly(item.id)
                    openItem(item)
                  }
                }}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    openItem(item)
                  } else if (e.key === ' ') {
                    e.preventDefault()
                    toggleSelect(item.id)
                  }
                }}
                className={cn(
                  'group relative flex flex-col rounded-xl border bg-background p-3 text-left transition-[border-color,background-color,box-shadow] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer',
                  isCut && 'opacity-50',
                  isDropHighlight
                    ? 'border-primary bg-accent ring-2 ring-primary/40 shadow-sm'
                    : isSelected
                      ? 'border-primary/65 bg-primary/[0.05] shadow-2xs'
                      : 'border-border hover:border-primary/35 hover:shadow-xs',
                )}
              >
                {/* Preview surface */}
                <div
                  className={cn(
                    'relative mb-3 flex h-28 w-full items-center justify-center overflow-hidden rounded-lg border border-border-subtle',
                    item.thumbUrl ? 'bg-surface-subtle' : PREVIEW_TINTS[item.category],
                  )}
                >
                  {item.thumbUrl ? (
                    <>
                      <img
                        src={item.thumbUrl}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                      {item.category === 'video' && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                          <span className="flex h-8.5 w-8.5 items-center justify-center rounded-full bg-primary/90 text-white shadow-sm transition-transform duration-150 group-hover:scale-105">
                            <Play className="h-3.5 w-3.5 fill-current" />
                          </span>
                        </span>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5">
                      <FileIcon category={item.category} size="lg" />
                      <span className="font-mono text-[10.5px] font-medium tracking-wide text-subtle-foreground">
                        {formatCategoryLabel(item.category, item.extension)}
                      </span>
                    </div>
                  )}

                  {item.duration !== undefined && item.duration > 0 && (
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-white">
                      {formatDurationBadge(item.duration)}
                    </span>
                  )}

                  {/* Top-left selection checkbox */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={cn(
                      'absolute left-2 top-2 rounded bg-background/85 p-0.5 backdrop-blur-xs transition-opacity',
                      isSelected
                        ? 'opacity-100'
                        : 'opacity-55 group-hover:opacity-100 focus-within:opacity-100',
                    )}
                  >
                    <Checkbox
                      aria-label={`Select ${item.name}`}
                      checked={isSelected}
                      onCheckedChange={() => toggleSelect(item.id)}
                    />
                  </div>

                  {/* Top-right actions & star */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-1.5 top-1.5 flex items-center gap-0.5"
                  >
                    {!item.trashed && (
                      <button
                        type="button"
                        aria-label={item.starred ? `Unstar ${item.name}` : `Star ${item.name}`}
                        onClick={() => void toggleStar(item.id)}
                        className={cn(
                          'flex h-6 w-6 items-center justify-center rounded bg-background/80 backdrop-blur-xs transition-opacity cursor-pointer',
                          item.starred
                            ? 'text-amber-500 opacity-100'
                            : 'text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground group-hover:opacity-100',
                        )}
                      >
                        <Star className={cn('h-3.5 w-3.5', item.starred && 'fill-current')} />
                      </button>
                    )}

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Actions for ${item.name}`}
                          className="h-6 w-6 bg-background/80 text-muted-foreground opacity-0 backdrop-blur-xs transition-opacity hover:text-foreground group-hover:opacity-100 data-[state=open]:opacity-100"
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <FileItemMenu item={item} variant="dropdown" />
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Footer metadata */}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-foreground">{item.name}</p>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                    <span className="font-mono tabular-nums">
                      {isFolder ? `${item.itemCount ?? 0} items` : formatBytes(item.sizeBytes)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate tabular-nums">
                      {formatRelativeDate(item.modifiedAt)}
                    </span>
                  </div>
                </div>
              </div>
            </ContextMenuTrigger>

            <ContextMenuContent>
              <FileItemMenu item={item} variant="context" />
            </ContextMenuContent>
          </ContextMenu>
        )
      })}
    </div>
  )
}
