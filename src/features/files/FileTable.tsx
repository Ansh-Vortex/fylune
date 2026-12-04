import * as React from 'react'
import { ArrowDown, ArrowUp, MoreHorizontal, Star } from 'lucide-react'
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
import { formatCategoryLabel, type DriveItem, type SortField } from './types'

interface FileTableProps {
  items: DriveItem[]
}

const CATEGORY_DOTS: Record<DriveItem['category'], string> = {
  folder: 'bg-amber-500',
  document: 'bg-blue-500',
  spreadsheet: 'bg-emerald-500',
  presentation: 'bg-orange-500',
  image: 'bg-indigo-500',
  video: 'bg-rose-500',
  audio: 'bg-cyan-500',
  archive: 'bg-violet-500',
  code: 'bg-teal-500',
  other: 'bg-slate-400',
}

export function FileTable({ items }: FileTableProps) {
  const selectedIds = useWorkspaceStore((s) => s.selectedIds)
  const inspectedItemId = useWorkspaceStore((s) => s.inspectedItemId)
  const sortField = useWorkspaceStore((s) => s.sortField)
  const sortDirection = useWorkspaceStore((s) => s.sortDirection)
  const clipboard = useWorkspaceStore((s) => s.clipboard)

  const toggleSelect = useWorkspaceStore((s) => s.toggleSelect)
  const selectRange = useWorkspaceStore((s) => s.selectRange)
  const selectOnly = useWorkspaceStore((s) => s.selectOnly)
  const selectAll = useWorkspaceStore((s) => s.selectAll)
  const clearSelection = useWorkspaceStore((s) => s.clearSelection)
  const setSort = useWorkspaceStore((s) => s.setSort)
  const openFolder = useWorkspaceStore((s) => s.openFolder)
  const openViewer = useWorkspaceStore((s) => s.openViewer)
  const toggleStar = useWorkspaceStore((s) => s.toggleStar)
  const moveItems = useWorkspaceStore((s) => s.moveItems)

  const [dropTargetId, setDropTargetId] = React.useState<string | null>(null)

  const allIds = React.useMemo(() => items.map((item) => item.id), [items])
  const selectedCount = items.filter((item) => selectedIds.includes(item.id)).length
  const allSelected = items.length > 0 && selectedCount === items.length
  const someSelected = selectedCount > 0 && !allSelected

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null
    return sortDirection === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-foreground" />
    ) : (
      <ArrowDown className="h-3 w-3 text-foreground" />
    )
  }

  const openItem = (item: DriveItem) => {
    if (item.category === 'folder' && !item.trashed) {
      openFolder(item.id)
    } else if (item.category !== 'folder') {
      openViewer(item.id)
    }
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-border-subtle bg-surface-subtle/80 text-[11.5px] font-medium text-muted-foreground">
            <th className="w-10 px-3.5 py-2.5">
              <Checkbox
                aria-label="Select all items"
                checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                onCheckedChange={(checked) => {
                  if (checked) {
                    selectAll(allIds)
                  } else {
                    clearSelection()
                  }
                }}
              />
            </th>
            <th className="px-2 py-2.5">
              <button
                type="button"
                onClick={() => setSort('name')}
                className="inline-flex items-center gap-1 transition-colors hover:text-foreground cursor-pointer"
              >
                Name
                {renderSortIcon('name')}
              </button>
            </th>
            <th className="hidden w-28 px-3 py-2.5 sm:table-cell">
              <button
                type="button"
                onClick={() => setSort('type')}
                className="inline-flex items-center gap-1 transition-colors hover:text-foreground cursor-pointer"
              >
                Type
                {renderSortIcon('type')}
              </button>
            </th>
            <th className="hidden w-28 px-3 py-2.5 md:table-cell">
              <button
                type="button"
                onClick={() => setSort('size')}
                className="inline-flex items-center gap-1 transition-colors hover:text-foreground cursor-pointer"
              >
                Size
                {renderSortIcon('size')}
              </button>
            </th>
            <th className="hidden w-36 px-3 py-2.5 lg:table-cell">
              <button
                type="button"
                onClick={() => setSort('modifiedAt')}
                className="inline-flex items-center gap-1 transition-colors hover:text-foreground cursor-pointer"
              >
                Modified
                {renderSortIcon('modifiedAt')}
              </button>
            </th>
            <th className="w-12 px-3 py-2.5 text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-border-subtle">
          {items.map((item) => {
            const isSelected = selectedIds.includes(item.id)
            const isInspected = inspectedItemId === item.id
            const isCut = clipboard?.mode === 'cut' && clipboard.itemIds.includes(item.id)
            const isFolderTarget = item.category === 'folder' && !item.trashed
            const isDropHighlight = dropTargetId === item.id

            return (
              <ContextMenu key={item.id}>
                <ContextMenuTrigger asChild>
                  <tr
                    tabIndex={0}
                    data-selected={isSelected}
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
                      'group transition-colors duration-100 outline-none focus-visible:bg-accent/70 cursor-pointer',
                      isCut && 'opacity-50',
                      isDropHighlight
                        ? 'bg-accent ring-2 ring-inset ring-primary/50'
                        : isSelected
                          ? 'bg-primary/[0.08]'
                          : isInspected
                            ? 'bg-accent/60 hover:bg-accent/80'
                            : 'hover:bg-accent/55',
                    )}
                  >
                    <td className="px-3.5 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        aria-label={`Select ${item.name}`}
                        checked={isSelected}
                        onCheckedChange={() => toggleSelect(item.id)}
                      />
                    </td>

                    <td className="max-w-0 px-2 py-2.5">
                      <div className="flex items-center gap-2.5">
                        {item.thumbUrl ? (
                          <img
                            src={item.thumbUrl}
                            alt=""
                            className="h-7.5 w-7.5 shrink-0 rounded-md border border-border object-cover"
                          />
                        ) : (
                          <FileIcon category={item.category} size="md" />
                        )}
                        <div className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-foreground">
                            {item.name}
                          </span>
                          <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground sm:hidden">
                            <span>{formatCategoryLabel(item.category, item.extension)}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {item.category === 'folder'
                                ? `${item.itemCount ?? 0} items`
                                : formatBytes(item.sizeBytes)}
                            </span>
                          </div>
                        </div>

                        {!item.trashed && (
                          <button
                            type="button"
                            aria-label={item.starred ? `Unstar ${item.name}` : `Star ${item.name}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              void toggleStar(item.id)
                            }}
                            className={cn(
                              'rounded p-1 transition-opacity cursor-pointer',
                              item.starred
                                ? 'text-amber-500 opacity-100'
                                : 'text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100',
                            )}
                          >
                            <Star className={cn('h-3.5 w-3.5', item.starred && 'fill-current')} />
                          </button>
                        )}
                      </div>
                    </td>

                    <td className="hidden px-3 py-2.5 text-[12px] text-muted-foreground sm:table-cell">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 font-mono text-[11px] font-medium text-foreground/85">
                        <span className={cn('h-1.5 w-1.5 rounded-full', CATEGORY_DOTS[item.category])} />
                        {formatCategoryLabel(item.category, item.extension)}
                      </span>
                    </td>

                    <td className="hidden px-3 py-2.5 font-mono text-[12px] tabular-nums text-muted-foreground md:table-cell">
                      {item.category === 'folder'
                        ? `${item.itemCount ?? 0} items`
                        : formatBytes(item.sizeBytes)}
                    </td>

                    <td className="hidden px-3 py-2.5 text-[12px] tabular-nums text-muted-foreground lg:table-cell">
                      {formatRelativeDate(item.modifiedAt)}
                    </td>

                    <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Actions for ${item.name}`}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <FileItemMenu item={item} variant="dropdown" />
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                </ContextMenuTrigger>

                <ContextMenuContent>
                  <FileItemMenu item={item} variant="context" />
                </ContextMenuContent>
              </ContextMenu>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
