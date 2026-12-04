import * as React from 'react'
import {
  Archive,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  FilePlus2,
  FolderInput,
  FolderPlus,
  LayoutGrid,
  List,
  PanelRight,
  RefreshCw,
  RotateCcw,
  Scissors,
  Search,
  Share2,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { extractPastePayload, readOsClipboardForPaste } from '@/lib/files/clipboard-utils'
import { isInternalDriveDrag, parseDraggedItemIds } from '@/lib/files/drag-utils'
import { cn, formatRelativeDate } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import {
  useWorkspaceStore,
  type FilterCategory,
} from '@/stores/useWorkspaceStore'
import { FileEmptyState } from './FileEmptyState'
import { FileGrid } from './FileGrid'
import { FileSkeleton } from './FileSkeleton'
import { FileTable } from './FileTable'
import type { DriveItem, NavSection, SortField } from './types'

const SECTION_TITLES: Record<Exclude<NavSection, 'settings'>, string> = {
  files: 'My Files',
  recent: 'Recent',
  starred: 'Starred',
  shared: 'Channel & Group',
  trash: 'Trash',
}

const QUICK_FILTER_PILLS: Array<{
  id: FilterCategory
  label: string
  dot?: string
}> = [
  { id: 'all', label: 'All' },
  { id: 'folder', label: 'Folders', dot: 'bg-amber-500' },
  { id: 'image', label: 'Images', dot: 'bg-indigo-500' },
  { id: 'video', label: 'Videos', dot: 'bg-rose-500' },
  { id: 'audio', label: 'Audio', dot: 'bg-cyan-500' },
  { id: 'document', label: 'Docs', dot: 'bg-blue-500' },
  { id: 'archive', label: 'Archives', dot: 'bg-violet-500' },
  { id: 'code', label: 'Code', dot: 'bg-teal-500' },
]

function buildBreadcrumbs(items: DriveItem[], currentFolderId: string | null): DriveItem[] {
  const trail: DriveItem[] = []
  let cursorId = currentFolderId
  const seen = new Set<string>()

  while (cursorId && !seen.has(cursorId)) {
    seen.add(cursorId)
    const folder = items.find((item) => item.id === cursorId)
    if (!folder) break
    trail.unshift(folder)
    cursorId = folder.parentId
  }
  return trail
}

export function FileWorkspace() {
  const storageTarget = useAuthStore((s) => s.storageTarget)
  const items = useWorkspaceStore((s) => s.items)
  const activeSection = useWorkspaceStore((s) => s.activeSection)
  const currentFolderId = useWorkspaceStore((s) => s.currentFolderId)
  const searchQuery = useWorkspaceStore((s) => s.searchQuery)
  const filterCategory = useWorkspaceStore((s) => s.filterCategory)
  const viewMode = useWorkspaceStore((s) => s.viewMode)
  const sortField = useWorkspaceStore((s) => s.sortField)
  const sortDirection = useWorkspaceStore((s) => s.sortDirection)
  const selectedIds = useWorkspaceStore((s) => s.selectedIds)
  const detailsOpen = useWorkspaceStore((s) => s.detailsOpen)
  const isLoading = useWorkspaceStore((s) => s.isLoading)
  const lastSyncedAt = useWorkspaceStore((s) => s.lastSyncedAt)
  const clipboard = useWorkspaceStore((s) => s.clipboard)

  const openFolder = useWorkspaceStore((s) => s.openFolder)
  const setSearchQuery = useWorkspaceStore((s) => s.setSearchQuery)
  const setFilterCategory = useWorkspaceStore((s) => s.setFilterCategory)
  const setViewMode = useWorkspaceStore((s) => s.setViewMode)
  const setSort = useWorkspaceStore((s) => s.setSort)
  const selectAll = useWorkspaceStore((s) => s.selectAll)
  const clearSelection = useWorkspaceStore((s) => s.clearSelection)
  const setDetailsOpen = useWorkspaceStore((s) => s.setDetailsOpen)
  const syncDrive = useWorkspaceStore((s) => s.syncDrive)
  const uploadFiles = useWorkspaceStore((s) => s.uploadFiles)
  const setNewFolderOpen = useWorkspaceStore((s) => s.setNewFolderOpen)
  const setNewTextFileOpen = useWorkspaceStore((s) => s.setNewTextFileOpen)
  const setMoveItemIds = useWorkspaceStore((s) => s.setMoveItemIds)
  const setCompressItemIds = useWorkspaceStore((s) => s.setCompressItemIds)
  const setDeletePermanentIds = useWorkspaceStore((s) => s.setDeletePermanentIds)
  const setHostItemIds = useWorkspaceStore((s) => s.setHostItemIds)
  const copyToClipboard = useWorkspaceStore((s) => s.copyToClipboard)
  const pasteFromClipboard = useWorkspaceStore((s) => s.pasteFromClipboard)
  const createTextFile = useWorkspaceStore((s) => s.createTextFile)
  const viewerItemId = useWorkspaceStore((s) => s.viewerItemId)
  const downloadSelectionAsZip = useWorkspaceStore((s) => s.downloadSelectionAsZip)
  const starItems = useWorkspaceStore((s) => s.starItems)
  const trashItems = useWorkspaceStore((s) => s.trashItems)
  const restoreItems = useWorkspaceStore((s) => s.restoreItems)
  const moveItems = useWorkspaceStore((s) => s.moveItems)

  const searchInputRef = React.useRef<HTMLInputElement | null>(null)
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)
  const folderInputRef = React.useRef<HTMLInputElement | null>(null)
  const [isDraggingOver, setIsDraggingOver] = React.useState(false)
  const [dropCrumbId, setDropCrumbId] = React.useState<string | null>(null)
  const dragDepthRef = React.useRef(0)
  const visibleIdsRef = React.useRef<string[]>([])

  // Enable directory picking on hidden folder input
  React.useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '')
      folderInputRef.current.setAttribute('directory', '')
    }
  }, [])

  // Universal keyboard shortcuts: "/" search, Esc clear selection, Ctrl+C / Ctrl+X items
  React.useEffect(() => {
    const isEditableFocused = () => {
      const el = document.activeElement
      if (!el) return false
      const tag = el.tagName
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (el instanceof HTMLElement && el.isContentEditable)
      )
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableFocused()) return

      if (e.key === 'Escape' && selectedIds.length > 0) {
        if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
        clearSelection()
        return
      }

      if (viewerItemId || document.querySelector('[role="dialog"], [role="alertdialog"]')) return

      if (e.key === '/') {
        e.preventDefault()
        searchInputRef.current?.focus()
        return
      }

      const hasNativeTextSelection = Boolean(window.getSelection()?.toString())
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        if (visibleIdsRef.current.length > 0) {
          e.preventDefault()
          selectAll(visibleIdsRef.current)
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && !hasNativeTextSelection) {
        if (selectedIds.length > 0) {
          e.preventDefault()
          copyToClipboard(selectedIds, 'copy')
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'x' && !hasNativeTextSelection) {
        if (selectedIds.length > 0) {
          e.preventDefault()
          copyToClipboard(selectedIds, 'cut')
        }
      } else if (e.key === 'Delete' && selectedIds.length > 0 && activeSection !== 'trash') {
        e.preventDefault()
        void trashItems(selectedIds)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeSection, clearSelection, copyToClipboard, selectAll, selectedIds, trashItems, viewerItemId])

  // Global OS -> Fylune paste (Ctrl/Cmd+V files, screenshots, or fallback to internal Fylune clipboard)
  React.useEffect(() => {
    const isEditableFocused = () => {
      const el = document.activeElement
      if (!el) return false
      const tag = el.tagName
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (el instanceof HTMLElement && el.isContentEditable)
      )
    }

    const onPaste = (e: ClipboardEvent) => {
      if (isEditableFocused() || viewerItemId || activeSection !== 'files') return

      const { files, text } = extractPastePayload(e)
      if (files.length > 0) {
        e.preventDefault()
        void uploadFiles(files.map((file) => ({ file })))
        return
      }

      if (clipboard) {
        e.preventDefault()
        void pasteFromClipboard(currentFolderId).catch((err) => {
          toast.error(err instanceof Error ? err.message : 'Unable to paste items.')
        })
        return
      }

      if (text) {
        e.preventDefault()
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
        void createTextFile(`pasted-${stamp}.txt`, text, currentFolderId).catch((err) => {
          toast.error(err instanceof Error ? err.message : 'Unable to save pasted text.')
        })
      }
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [
    activeSection,
    clipboard,
    createTextFile,
    currentFolderId,
    pasteFromClipboard,
    uploadFiles,
    viewerItemId,
  ])

  const handleUniversalPasteClick = async () => {
    try {
      if (clipboard) {
        await pasteFromClipboard(currentFolderId)
        return
      }
      const { files, text } = await readOsClipboardForPaste()
      if (files.length > 0) {
        await uploadFiles(files.map((file) => ({ file })))
        return
      }
      if (text) {
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
        await createTextFile(`pasted-${stamp}.txt`, text, currentFolderId)
        return
      }
      toast.info('Copy a file, screenshot, or text from your computer, or copy items inside Fylune first.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to paste from clipboard.')
    }
  }

  const breadcrumbs = React.useMemo(
    () => (activeSection === 'files' ? buildBreadcrumbs(items, currentFolderId) : []),
    [activeSection, items, currentFolderId],
  )

  const currentFolder = breadcrumbs[breadcrumbs.length - 1] ?? null

  const visibleItems = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    const filtered = items.filter((item) => {
      if (activeSection === 'trash') {
        if (!item.trashed) return false
      } else {
        if (item.trashed) return false
        if (activeSection === 'files') {
          if (!query && item.parentId !== currentFolderId) return false
        } else if (activeSection === 'starred') {
          if (!item.starred) return false
        } else if (activeSection === 'shared') {
          if (!item.shared) return false
        } else if (activeSection === 'recent') {
          if (item.category === 'folder') return false
        }
      }

      if (filterCategory !== 'all' && item.category !== filterCategory) {
        return false
      }

      if (query) {
        return (
          item.name.toLowerCase().includes(query) ||
          item.mimeType.toLowerCase().includes(query) ||
          (item.extension?.toLowerCase().includes(query) ?? false)
        )
      }

      return true
    })

    const effectiveSortField: SortField =
      activeSection === 'recent' && sortField === 'name' ? 'modifiedAt' : sortField
    const effectiveDirection =
      activeSection === 'recent' && sortField === 'name' ? 'desc' : sortDirection

    return [...filtered].sort((a, b) => {
      if (effectiveSortField === 'name' || effectiveSortField === 'type') {
        if (a.category === 'folder' && b.category !== 'folder') return -1
        if (a.category !== 'folder' && b.category === 'folder') return 1
      }

      let comparison: number
      if (effectiveSortField === 'name') {
        comparison = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      } else if (effectiveSortField === 'type') {
        comparison = a.category.localeCompare(b.category)
      } else if (effectiveSortField === 'size') {
        comparison = a.sizeBytes - b.sizeBytes
      } else {
        comparison = new Date(a.modifiedAt).getTime() - new Date(b.modifiedAt).getTime()
      }

      return effectiveDirection === 'asc' ? comparison : -comparison
    })
  }, [
    items,
    activeSection,
    currentFolderId,
    searchQuery,
    filterCategory,
    sortField,
    sortDirection,
  ])

  React.useEffect(() => {
    visibleIdsRef.current = visibleItems.map((i) => i.id)
  }, [visibleItems])

  const selectedItems = React.useMemo(
    () => items.filter((i) => selectedIds.includes(i.id)),
    [items, selectedIds],
  )

  const headingTitle =
    activeSection === 'files' && currentFolder
      ? currentFolder.name
      : activeSection === 'settings'
        ? 'My Files'
        : SECTION_TITLES[activeSection]

  const hasActiveFilters = searchQuery.trim().length > 0 || filterCategory !== 'all'

  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    dragDepthRef.current += 1
    setIsDraggingOver(true)
  }

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
  }

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDraggingOver(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    dragDepthRef.current = 0
    setIsDraggingOver(false)

    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return

    void uploadFiles(
      files.map((file) => ({
        file,
        relativePath: file.webkitRelativePath || undefined,
      })),
    )
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return
    void uploadFiles(
      files.map((file) => ({
        file,
        relativePath: file.webkitRelativePath || undefined,
      })),
    )
  }

  return (
    <div
      className="relative flex flex-1 flex-col overflow-hidden"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden native inputs for file & folder uploads */}
      <input
        id="fylune-upload-files"
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFileInputChange}
        className="hidden"
      />
      <input
        id="fylune-upload-folder"
        ref={folderInputRef}
        type="file"
        multiple
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Drag-and-drop overlay */}
      <AnimatePresence>
        {isDraggingOver && (
          <motion.div
            initial={{ opacity: 0, scale: 0.99 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-foreground/40 bg-background/90 backdrop-blur-[2px]"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground">
              <Upload className="h-5 w-5" />
            </div>
            <p className="mt-3 text-[14px] font-semibold text-foreground">
              Drop files to upload to {storageTarget?.title ?? 'Telegram'}
            </p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Uploaded directly via MTProto into {currentFolder ? currentFolder.name : 'My Files'}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Workspace body */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto max-w-[1280px] space-y-4">
          {/* Breadcrumbs + Top action buttons */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              {activeSection === 'files' && (
                <nav
                  aria-label="Breadcrumb"
                  className="flex flex-wrap items-center gap-1 text-[12px] text-muted-foreground"
                >
                  <button
                    type="button"
                    onClick={() => openFolder(null)}
                    onDragOver={(e) => {
                      if (!isInternalDriveDrag(e) || currentFolderId === null) return
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      if (dropCrumbId !== 'root') setDropCrumbId('root')
                    }}
                    onDragLeave={() => {
                      if (dropCrumbId === 'root') setDropCrumbId(null)
                    }}
                    onDrop={(e) => {
                      if (!isInternalDriveDrag(e) || currentFolderId === null) return
                      e.preventDefault()
                      e.stopPropagation()
                      setDropCrumbId(null)
                      const ids = parseDraggedItemIds(e)
                      if (ids.length > 0) void moveItems(ids, null)
                    }}
                    className={cn(
                      'rounded px-1.5 py-0.5 transition-colors hover:bg-accent hover:text-foreground cursor-pointer',
                      currentFolderId === null && 'font-medium text-foreground',
                      dropCrumbId === 'root' && 'bg-accent text-foreground ring-1 ring-primary/50',
                    )}
                  >
                    My Files
                  </button>
                  {breadcrumbs.map((folder, index) => {
                    const isLast = index === breadcrumbs.length - 1
                    return (
                      <React.Fragment key={folder.id}>
                        <ChevronRight className="h-3.5 w-3.5 text-subtle-foreground" />
                        <button
                          type="button"
                          onClick={() => openFolder(folder.id)}
                          onDragOver={(e) => {
                            if (!isInternalDriveDrag(e) || isLast) return
                            e.preventDefault()
                            e.dataTransfer.dropEffect = 'move'
                            if (dropCrumbId !== folder.id) setDropCrumbId(folder.id)
                          }}
                          onDragLeave={() => {
                            if (dropCrumbId === folder.id) setDropCrumbId(null)
                          }}
                          onDrop={(e) => {
                            if (!isInternalDriveDrag(e) || isLast) return
                            e.preventDefault()
                            e.stopPropagation()
                            setDropCrumbId(null)
                            const ids = parseDraggedItemIds(e)
                            if (ids.length > 0 && !ids.includes(folder.id)) {
                              void moveItems(ids, folder.id)
                            }
                          }}
                          className={cn(
                            'max-w-[180px] truncate rounded px-1.5 py-0.5 transition-colors hover:bg-accent hover:text-foreground cursor-pointer',
                            isLast && 'font-medium text-foreground',
                            dropCrumbId === folder.id &&
                              'bg-accent text-foreground ring-1 ring-primary/50',
                          )}
                        >
                          {folder.name}
                        </button>
                      </React.Fragment>
                    )
                  })}
                </nav>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate text-[20px] font-semibold tracking-[-0.02em] text-foreground">
                  {headingTitle}
                </h1>
                {storageTarget && (
                  <Badge
                    variant="outline"
                    className="gap-1.5 border-emerald-500/25 bg-emerald-500/8 font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {storageTarget.title}
                  </Badge>
                )}
                {lastSyncedAt && (
                  <span className="hidden text-[11.5px] text-subtle-foreground sm:inline">
                    Synced {formatRelativeDate(lastSyncedAt)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeSection === 'files' && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant={clipboard ? 'secondary' : 'outline'}
                      size="sm"
                      onClick={() => void handleUniversalPasteClick()}
                      className={
                        clipboard
                          ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/18 dark:text-emerald-300'
                          : undefined
                      }
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      {clipboard ? (
                        `Paste ${clipboard.itemIds.length}`
                      ) : (
                        <span className="hidden sm:inline">Paste</span>
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {clipboard
                      ? `Paste ${clipboard.itemIds.length} queued item(s)`
                      : 'Paste files, screenshots, or text from your device clipboard (Ctrl+V)'}
                  </TooltipContent>
                </Tooltip>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setNewTextFileOpen(true)}
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New file</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setNewFolderOpen(true)}
              >
                <FolderPlus className="h-3.5 w-3.5" />
                New folder
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload
              </Button>
            </div>
          </div>

          {/* Search, Filter, Sort & View Toolbar */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                type="search"
                aria-label="Search files"
                placeholder="Search files and folders..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-12"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 sm:inline-flex">
                  <Kbd>/</Kbd>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-[140px]">
                <Select
                  value={filterCategory}
                  onValueChange={(value) => setFilterCategory(value as FilterCategory)}
                >
                  <SelectTrigger aria-label="Filter by file type">
                    <div className="flex items-center gap-1.5 truncate">
                      <SlidersHorizontal className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <SelectValue placeholder="All types" />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    <SelectItem value="folder">Folders</SelectItem>
                    <SelectItem value="document">Documents</SelectItem>
                    <SelectItem value="spreadsheet">Spreadsheets</SelectItem>
                    <SelectItem value="presentation">Presentations</SelectItem>
                    <SelectItem value="image">Images</SelectItem>
                    <SelectItem value="video">Videos</SelectItem>
                    <SelectItem value="audio">Audio</SelectItem>
                    <SelectItem value="archive">Archives</SelectItem>
                    <SelectItem value="code">Code</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="w-[155px]">
                <Select
                  value={`${sortField}:${sortDirection}`}
                  onValueChange={(value) => {
                    const [field, dir] = value.split(':') as [SortField, 'asc' | 'desc']
                    setSort(field, dir)
                  }}
                >
                  <SelectTrigger aria-label="Sort items">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="modifiedAt:desc">Modified (Newest)</SelectItem>
                    <SelectItem value="modifiedAt:asc">Modified (Oldest)</SelectItem>
                    <SelectItem value="name:asc">Name (A–Z)</SelectItem>
                    <SelectItem value="name:desc">Name (Z–A)</SelectItem>
                    <SelectItem value="size:desc">Size (Largest)</SelectItem>
                    <SelectItem value="size:asc">Size (Smallest)</SelectItem>
                    <SelectItem value="type:asc">Type (A–Z)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Grid / List toggle */}
              <div
                role="group"
                aria-label="View layout"
                className="inline-flex h-8 items-center rounded-md border border-border bg-background p-0.5"
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="List view"
                      aria-pressed={viewMode === 'list'}
                      className={cn(
                        'relative inline-flex h-6.5 w-7 items-center justify-center rounded-[4px] transition-colors cursor-pointer',
                        viewMode === 'list'
                          ? 'text-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {viewMode === 'list' && (
                        <motion.span
                          layoutId="view-mode-pill"
                          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                          className="absolute inset-0 rounded-[4px] bg-secondary"
                        />
                      )}
                      <List className="relative z-10 h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>List view</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid view"
                      aria-pressed={viewMode === 'grid'}
                      className={cn(
                        'relative inline-flex h-6.5 w-7 items-center justify-center rounded-[4px] transition-colors cursor-pointer',
                        viewMode === 'grid'
                          ? 'text-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {viewMode === 'grid' && (
                        <motion.span
                          layoutId="view-mode-pill"
                          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                          className="absolute inset-0 rounded-[4px] bg-secondary"
                        />
                      )}
                      <LayoutGrid className="relative z-10 h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Grid view</TooltipContent>
                </Tooltip>
              </div>

              {/* Real Telegram sync */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Sync with Telegram"
                    disabled={isLoading}
                    onClick={() => void syncDrive()}
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Sync from Telegram</TooltipContent>
              </Tooltip>

              {/* Details panel toggle */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant={detailsOpen ? 'secondary' : 'outline'}
                    size="icon"
                    aria-label="Toggle properties panel"
                    aria-pressed={detailsOpen}
                    onClick={() => setDetailsOpen(!detailsOpen)}
                  >
                    <PanelRight className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Properties</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Colorful quick type filter pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_FILTER_PILLS.map((pill) => {
              const active = filterCategory === pill.id
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterCategory(pill.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-primary/35 bg-primary/10 text-primary'
                      : 'border-border-subtle bg-surface-subtle/70 text-muted-foreground hover:border-border hover:bg-secondary hover:text-foreground',
                  )}
                >
                  {pill.dot && <span className={cn('h-1.5 w-1.5 rounded-full', pill.dot)} />}
                  {pill.label}
                </button>
              )
            })}
          </div>

          {/* Bulk selection action bar */}
          <AnimatePresence>
            {selectedIds.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/[0.06] px-3.5 py-2 text-[12.5px]"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 font-mono text-[11px] font-semibold tabular-nums text-primary-foreground">
                    {selectedIds.length}
                  </span>
                  <span className="font-medium text-foreground">
                    {selectedIds.length === 1 ? 'item selected' : 'items selected'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {activeSection !== 'trash' ? (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void downloadSelectionAsZip(selectedItems)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCompressItemIds(selectedIds)}
                      >
                        <Archive className="h-3.5 w-3.5" />
                        Compress
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => copyToClipboard(selectedIds, 'cut')}
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        Cut
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => copyToClipboard(selectedIds, 'copy')}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </Button>

                      {selectedItems.some((i) => Boolean(i.messageId) || i.category === 'folder') && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setHostItemIds(selectedIds)}
                          className="text-primary hover:bg-primary/10 hover:text-primary"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          {selectedItems.length > 1 || selectedItems[0]?.category === 'folder'
                            ? 'Share bundle'
                            : 'Share link'}
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setMoveItemIds(selectedIds)}
                      >
                        <FolderInput className="h-3.5 w-3.5" />
                        Move
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const allStarred = selectedItems.every((i) => i.starred)
                          void starItems(selectedIds, !allStarred)
                        }}
                      >
                        <Star className="h-3.5 w-3.5" />
                        Star
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void trashItems(selectedIds)}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Trash
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void restoreItems(selectedIds)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </Button>
                      {storageTarget?.canDeleteMessages && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeletePermanentIds(selectedIds)}
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete permanently
                        </Button>
                      )}
                    </>
                  )}

                  <Button type="button" variant="ghost" size="sm" onClick={clearSelection}>
                    <X className="h-3.5 w-3.5" />
                    Clear
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Content area */}
          <AnimatePresence mode="wait" initial={false}>
            {isLoading && items.length === 0 ? (
              <motion.div
                key="skeleton"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
              >
                <FileSkeleton viewMode={viewMode} />
              </motion.div>
            ) : visibleItems.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
              >
                <FileEmptyState
                  section={activeSection}
                  hasActiveFilters={hasActiveFilters}
                  searchQuery={searchQuery}
                  onClearFilters={() => {
                    setSearchQuery('')
                    setFilterCategory('all')
                  }}
                  onTriggerUpload={() => fileInputRef.current?.click()}
                />
              </motion.div>
            ) : (
              <motion.div
                key={`${activeSection}-${currentFolderId ?? 'root'}-${viewMode}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {viewMode === 'list' ? (
                  <FileTable items={visibleItems} />
                ) : (
                  <FileGrid items={visibleItems} />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
