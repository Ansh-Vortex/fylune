import { create } from 'zustand'
import { toast } from 'sonner'
import type {
  DriveItem,
  FileCategory,
  NavSection,
  SortDirection,
  SortField,
  ViewMode,
} from '@/features/files/types'
import { createZipArchive, guessMimeFromName } from '@/lib/files/archive-utils'
import { copyDriveItemToDeviceClipboard } from '@/lib/files/clipboard-utils'
import { buildHostingLinks } from '@/lib/files/hosting-utils'
import type {
  DriveManifest,
  DriveManifestFolder,
  StorageTarget,
} from '@/lib/storage/idb-vault'
import {
  clearDriveRuntimeCache,
  deleteTelegramMessagesPermanently,
  downloadDriveItemBytes,
  duplicateMessageInTarget,
  getDriveItemsFromLiveMessages,
  loadItemThumbnailUrl,
  persistDriveManifest,
  syncTelegramDrive,
  uploadFileToTelegram,
} from '@/lib/telegram/drive-service'
import { mapTelegramError } from '@/lib/telegram/errors'
import { useAuthStore } from './useAuthStore'
import { useTransferStore } from './useTransferStore'

export type FilterCategory = 'all' | FileCategory

export interface ClipboardState {
  mode: 'cut' | 'copy'
  itemIds: string[]
}

interface WorkspaceState {
  items: DriveItem[]
  manifest: DriveManifest
  activeSection: NavSection
  currentFolderId: string | null
  searchQuery: string
  filterCategory: FilterCategory
  viewMode: ViewMode
  sortField: SortField
  sortDirection: SortDirection
  selectedIds: string[]
  inspectedItemId: string | null
  detailsOpen: boolean
  sidebarCollapsed: boolean
  mobileNavOpen: boolean
  isLoading: boolean
  syncError: string | null
  lastSyncedAt: number | null
  clipboard: ClipboardState | null

  // Modals & viewers
  viewerItemId: string | null
  targetPickerOpen: boolean
  newFolderOpen: boolean
  newTextFileOpen: boolean
  renameItemId: string | null
  moveItemIds: string[]
  compressItemIds: string[]
  deletePermanentIds: string[]
  hostItemIds: string[]

  setSection: (section: NavSection) => void
  openFolder: (folderId: string | null) => void
  setSearchQuery: (query: string) => void
  setFilterCategory: (category: FilterCategory) => void
  setViewMode: (mode: ViewMode) => void
  setSort: (field: SortField, direction?: SortDirection) => void
  toggleSelect: (id: string) => void
  selectRange: (orderedIds: string[], targetId: string, additive?: boolean) => void
  selectOnly: (id: string) => void
  selectAll: (ids: string[]) => void
  clearSelection: () => void
  inspectItem: (id: string | null, openPanel?: boolean) => void
  setDetailsOpen: (open: boolean) => void
  toggleSidebarCollapsed: () => void
  setMobileNavOpen: (open: boolean) => void

  openViewer: (id: string | null) => void
  setTargetPickerOpen: (open: boolean) => void
  setNewFolderOpen: (open: boolean) => void
  setNewTextFileOpen: (open: boolean) => void
  setRenameItemId: (id: string | null) => void
  setMoveItemIds: (ids: string[]) => void
  setCompressItemIds: (ids: string[]) => void
  setDeletePermanentIds: (ids: string[]) => void
  setHostItemIds: (ids: string[]) => void
  setHostItemId: (id: string | null) => void

  syncDrive: (overrideTarget?: StorageTarget) => Promise<void>
  hydrateThumbnails: (itemsToLoad: DriveItem[]) => Promise<void>
  createFolder: (name: string, parentId?: string | null) => Promise<string>
  createTextFile: (name: string, content: string, parentId?: string | null) => Promise<void>
  uploadFiles: (
    files: Array<{ file: File; relativePath?: string }>,
    parentId?: string | null,
  ) => Promise<void>
  uploadRawBytes: (
    bytes: Uint8Array,
    fileName: string,
    mimeType: string,
    parentId: string | null,
  ) => Promise<DriveItem>
  downloadItem: (item: DriveItem) => Promise<boolean>
  downloadSelectionAsZip: (selectedItems: DriveItem[]) => Promise<void>
  compressItemsToZip: (
    selectedItems: DriveItem[],
    archiveName: string,
    level: 0 | 6 | 9,
  ) => Promise<void>
  saveEditedTextFile: (item: DriveItem, newContent: string) => Promise<void>
  renameItem: (id: string, newName: string) => Promise<void>
  moveItems: (ids: string[], targetParentId: string | null) => Promise<void>
  copyToClipboard: (ids: string[], mode: 'cut' | 'copy') => void
  pasteFromClipboard: (targetParentId: string | null) => Promise<void>
  toggleStar: (id: string) => Promise<void>
  starItems: (ids: string[], starred: boolean) => Promise<void>
  trashItems: (ids: string[]) => Promise<void>
  restoreItems: (ids: string[]) => Promise<void>
  deletePermanently: (ids: string[]) => Promise<void>
  updateItemDescription: (id: string, description: string) => Promise<void>
  resetWorkspace: () => void
}

const EMPTY_MANIFEST: DriveManifest = {
  v: 1,
  folders: [],
  overrides: {},
  updatedAt: 0,
}

let activeSyncGeneration = 0

function getTarget(): StorageTarget | null {
  return useAuthStore.getState().storageTarget
}

function makeFolderId(): string {
  return `fld-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function collectDescendants(items: DriveItem[], rootFolderIds: string[]): DriveItem[] {
  const collected: DriveItem[] = []
  const queue = [...rootFolderIds]
  const visited = new Set<string>(rootFolderIds)

  while (queue.length > 0) {
    const currentId = queue.shift()!
    for (const item of items) {
      if (item.parentId === currentId) {
        collected.push(item)
        if (item.category === 'folder' && !visited.has(item.id)) {
          visited.add(item.id)
          queue.push(item.id)
        }
      }
    }
  }
  return collected
}

function triggerBrowserSave(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  items: [],
  manifest: EMPTY_MANIFEST,
  activeSection: 'files',
  currentFolderId: null,
  searchQuery: '',
  filterCategory: 'all',
  viewMode: 'list',
  sortField: 'modifiedAt',
  sortDirection: 'desc',
  selectedIds: [],
  inspectedItemId: null,
  detailsOpen: false,
  sidebarCollapsed: false,
  mobileNavOpen: false,
  isLoading: false,
  syncError: null,
  lastSyncedAt: null,
  clipboard: null,

  viewerItemId: null,
  targetPickerOpen: false,
  newFolderOpen: false,
  newTextFileOpen: false,
  renameItemId: null,
  moveItemIds: [],
  compressItemIds: [],
  deletePermanentIds: [],
  hostItemIds: [],

  setSection: (section) => {
    set({
      activeSection: section,
      currentFolderId: null,
      selectedIds: [],
      searchQuery: '',
      filterCategory: 'all',
      mobileNavOpen: false,
    })
  },

  openFolder: (folderId) => {
    set({
      activeSection: 'files',
      currentFolderId: folderId,
      selectedIds: [],
    })
  },

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setFilterCategory: (filterCategory) => set({ filterCategory, selectedIds: [] }),
  setViewMode: (viewMode) => set({ viewMode }),

  setSort: (field, direction) => {
    const current = get()
    const nextDirection =
      direction ??
      (current.sortField === field
        ? current.sortDirection === 'asc'
          ? 'desc'
          : 'asc'
        : 'asc')
    set({ sortField: field, sortDirection: nextDirection })
  },

  toggleSelect: (id) => {
    const current = get().selectedIds
    const exists = current.includes(id)
    set({
      selectedIds: exists ? current.filter((item) => item !== id) : [...current, id],
      inspectedItemId: id,
    })
  },

  selectRange: (orderedIds, targetId, additive = false) => {
    const state = get()
    const anchor = state.inspectedItemId ?? state.selectedIds[state.selectedIds.length - 1]
    const anchorIdx = anchor ? orderedIds.indexOf(anchor) : -1
    const targetIdx = orderedIds.indexOf(targetId)

    if (targetIdx === -1) return
    if (anchorIdx === -1) {
      set({
        selectedIds: additive ? Array.from(new Set([...state.selectedIds, targetId])) : [targetId],
        inspectedItemId: targetId,
      })
      return
    }

    const start = Math.min(anchorIdx, targetIdx)
    const end = Math.max(anchorIdx, targetIdx)
    const slice = orderedIds.slice(start, end + 1)
    set({
      selectedIds: additive ? Array.from(new Set([...state.selectedIds, ...slice])) : slice,
    })
  },

  selectOnly: (id) => set({ selectedIds: [id], inspectedItemId: id }),
  selectAll: (ids) => set({ selectedIds: ids }),
  clearSelection: () => set({ selectedIds: [] }),

  inspectItem: (id, openPanel = true) => {
    set((state) => ({
      inspectedItemId: id,
      detailsOpen: id ? openPanel : state.detailsOpen,
    }))
  },

  setDetailsOpen: (detailsOpen) => set({ detailsOpen }),
  toggleSidebarCollapsed: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),

  openViewer: (viewerItemId) => set({ viewerItemId }),
  setTargetPickerOpen: (targetPickerOpen) => set({ targetPickerOpen }),
  setNewFolderOpen: (newFolderOpen) => set({ newFolderOpen }),
  setNewTextFileOpen: (newTextFileOpen) => set({ newTextFileOpen }),
  setRenameItemId: (renameItemId) => set({ renameItemId }),
  setMoveItemIds: (moveItemIds) => set({ moveItemIds }),
  setCompressItemIds: (compressItemIds) => set({ compressItemIds }),
  setDeletePermanentIds: (deletePermanentIds) => set({ deletePermanentIds }),
  setHostItemIds: (hostItemIds) => set({ hostItemIds }),
  setHostItemId: (hostItemId) => set({ hostItemIds: hostItemId ? [hostItemId] : [] }),

  syncDrive: async (overrideTarget) => {
    const target = overrideTarget ?? getTarget()
    if (!target) return

    const generation = ++activeSyncGeneration
    set({ isLoading: true, syncError: null })
    try {
      const result = await syncTelegramDrive(target)
      if (generation !== activeSyncGeneration) return
      set({
        items: result.items,
        manifest: result.manifest,
        isLoading: false,
        lastSyncedAt: Date.now(),
        syncError: null,
      })
      void get().hydrateThumbnails(result.items.slice(0, 24))
    } catch (err) {
      if (generation !== activeSyncGeneration) return
      const mapped = mapTelegramError(err)
      set({
        isLoading: false,
        syncError: mapped.message,
      })
      toast.error(mapped.message)
    }
  },

  hydrateThumbnails: async (itemsToLoad) => {
    const generation = activeSyncGeneration
    const candidates = itemsToLoad.filter(
      (item) =>
        item.messageId &&
        !item.thumbUrl &&
        (item.category === 'image' || item.category === 'video'),
    )
    for (const candidate of candidates) {
      if (generation !== activeSyncGeneration) return
      if (!candidate.messageId) continue
      const url = await loadItemThumbnailUrl(candidate.messageId)
      if (generation !== activeSyncGeneration) return
      if (url) {
        set((state) => ({
          items: state.items.map((item) =>
            item.id === candidate.id ? { ...item, thumbUrl: url } : item,
          ),
        }))
      }
    }
  },

  createFolder: (name, parentIdOverride) => {
    const target = getTarget()
    if (!target) {
      set({ targetPickerOpen: true })
      return Promise.reject(new Error('Choose a Telegram storage location first.'))
    }

    const cleanName = name.trim()
    if (!cleanName) return Promise.reject(new Error('Folder name cannot be empty.'))

    const parentId = parentIdOverride !== undefined ? parentIdOverride : get().currentFolderId
    const now = new Date().toISOString()
    const folder: DriveManifestFolder = {
      id: makeFolderId(),
      parentId,
      name: cleanName,
      createdAt: now,
      modifiedAt: now,
    }

    const nextManifest: DriveManifest = {
      ...get().manifest,
      folders: [...get().manifest.folders, folder],
      updatedAt: Date.now(),
    }

    const nextItems = getDriveItemsFromLiveMessages(target, nextManifest)
    set((state) => ({
      manifest: nextManifest,
      items: nextItems,
      activeSection: state.activeSection === 'files' ? 'files' : 'files',
      filterCategory:
        state.filterCategory === 'all' || state.filterCategory === 'folder'
          ? state.filterCategory
          : 'all',
    }))
    // Update UI immediately and persist index to IndexedDB + Telegram without blocking folder creation
    void persistDriveManifest(target, nextManifest)
    toast.success(`Created folder "${cleanName}"`)
    return Promise.resolve(folder.id)
  },

  createTextFile: async (name, content, parentIdOverride) => {
    const cleanName = name.trim()
    if (!cleanName) throw new Error('File name cannot be empty.')
    const mime = guessMimeFromName(cleanName)
    const bytes = new TextEncoder().encode(content)
    const parentId = parentIdOverride !== undefined ? parentIdOverride : get().currentFolderId
    await get().uploadRawBytes(bytes, cleanName, mime, parentId)
    toast.success(`Created "${cleanName}"`)
  },

  uploadRawBytes: async (bytes, fileName, mimeType, parentId) => {
    const target = getTarget()
    if (!target) throw new Error('Select a Telegram storage location first.')
    if (!target.canPost) throw new Error('Selected target is read-only.')

    const transferStore = useTransferStore.getState()
    const { id: taskId, signal } = transferStore.addTask({
      kind: 'upload',
      label: fileName,
      bytesTotal: bytes.byteLength,
      onRetry: () => get().uploadRawBytes(bytes, fileName, mimeType, parentId),
    })

    try {
      const file = new File([new Uint8Array(bytes)], fileName, { type: mimeType })
      const { item } = await uploadFileToTelegram({
        target,
        file,
        fileName,
        mimeType,
        parentId,
        onProgress: (uploaded, total) => transferStore.updateProgress(taskId, uploaded, total),
        abortSignal: signal,
      })

      transferStore.completeTask(taskId)

      const nextManifest: DriveManifest = {
        ...get().manifest,
        overrides: parentId
          ? {
              ...get().manifest.overrides,
              [String(item.messageId)]: {
                ...get().manifest.overrides[String(item.messageId)],
                parentId,
              },
            }
          : get().manifest.overrides,
        updatedAt: Date.now(),
      }

      const nextItems = getDriveItemsFromLiveMessages(target, nextManifest)
      set({ manifest: nextManifest, items: nextItems })

      if (parentId) {
        await persistDriveManifest(target, nextManifest)
      }
      void get().hydrateThumbnails([item])
      return item
    } catch (err) {
      const mapped = mapTelegramError(err)
      transferStore.failTask(taskId, mapped.message)
      throw err
    }
  },

  uploadFiles: async (entries, parentIdOverride) => {
    const target = getTarget()
    if (!target) {
      toast.error('Choose a Telegram storage location first.')
      set({ targetPickerOpen: true })
      return
    }
    if (!target.canPost) {
      toast.error('The selected Telegram channel is read-only.')
      return
    }

    const baseParentId =
      parentIdOverride !== undefined ? parentIdOverride : get().currentFolderId

    // Ensure nested folders exist when uploading directories (webkitRelativePath)
    const folderPathCache = new Map<string, string>()

    const ensureFolderPath = async (segments: string[]): Promise<string | null> => {
      let currentParent = baseParentId
      let accKey = ''
      for (const segment of segments) {
        const clean = segment.trim()
        if (!clean) continue
        accKey = accKey ? `${accKey}/${clean}` : clean
        const cached = folderPathCache.get(accKey)
        if (cached) {
          currentParent = cached
          continue
        }
        const existing = get().items.find(
          (i) =>
            i.category === 'folder' &&
            !i.trashed &&
            i.parentId === currentParent &&
            i.name.toLowerCase() === clean.toLowerCase(),
        )
        if (existing) {
          folderPathCache.set(accKey, existing.id)
          currentParent = existing.id
        } else {
          const createdId = await get().createFolder(clean, currentParent)
          folderPathCache.set(accKey, createdId)
          currentParent = createdId
        }
      }
      return currentParent
    }

    let successCount = 0
    let lastUploadedName = ''
    for (const entry of entries) {
      const rel = entry.relativePath?.replace(/\\/g, '/') ?? ''
      const parts = rel.split('/').filter(Boolean)
      const dirSegments = parts.length > 1 ? parts.slice(0, -1) : []
      const targetFolderId =
        dirSegments.length > 0 ? await ensureFolderPath(dirSegments) : baseParentId

      try {
        const bytes = new Uint8Array(await entry.file.arrayBuffer())
        await get().uploadRawBytes(
          bytes,
          entry.file.name,
          entry.file.type || guessMimeFromName(entry.file.name),
          targetFolderId,
        )
        successCount += 1
        lastUploadedName = entry.file.name
      } catch (err) {
        const mapped = mapTelegramError(err)
        if (mapped.code !== 'ABORTED') {
          toast.error(`Failed uploading ${entry.file.name}: ${mapped.message}`)
        }
      }
    }

    if (successCount > 0) {
      toast.success(
        successCount === 1
          ? `Uploaded "${lastUploadedName || 'file'}" to ${target.title}`
          : `Uploaded ${successCount} files to ${target.title}`,
      )
    }
  },

  downloadItem: async (item) => {
    if (!item.messageId) {
      toast.error('Select a file (or use Compress/Download ZIP for folders).')
      return false
    }

    const transferStore = useTransferStore.getState()
    const { id: taskId, signal } = transferStore.addTask({
      kind: 'download',
      label: item.name,
      bytesTotal: item.sizeBytes,
      onRetry: () => get().downloadItem(item),
    })

    try {
      const bytes = await downloadDriveItemBytes({
        messageId: item.messageId,
        onProgress: (downloaded, total) => transferStore.updateProgress(taskId, downloaded, total),
        abortSignal: signal,
      })
      transferStore.completeTask(taskId)
      triggerBrowserSave(new Blob([new Uint8Array(bytes)], { type: item.mimeType }), item.name)
      toast.success(`Downloaded "${item.name}"`)
      return true
    } catch (err) {
      const mapped = mapTelegramError(err)
      transferStore.failTask(taskId, mapped.message)
      if (mapped.code !== 'ABORTED') {
        toast.error(mapped.message)
      }
      return false
    }
  },

  downloadSelectionAsZip: async (selectedItems) => {
    const allItems = get().items
    const filesToZip: Array<{ item: DriveItem; path: string }> = []
    const visited = new Set<string>()

    const walk = (item: DriveItem, prefix: string) => {
      if (visited.has(item.id)) return
      visited.add(item.id)
      if (item.category === 'folder') {
        const children = allItems.filter((c) => !c.trashed && c.parentId === item.id)
        for (const child of children) {
          walk(child, prefix ? `${prefix}/${item.name}` : item.name)
        }
      } else if (item.messageId) {
        filesToZip.push({
          item,
          path: prefix ? `${prefix}/${item.name}` : item.name,
        })
      }
    }

    for (const item of selectedItems) {
      walk(item, '')
    }

    if (filesToZip.length === 0) {
      toast.error('No downloadable files inside the selection.')
      return
    }

    const transferStore = useTransferStore.getState()
    const zipName =
      selectedItems.length === 1 ? `${selectedItems[0]?.name ?? 'archive'}.zip` : 'fylune-bundle.zip'
    const totalBytes = filesToZip.reduce((acc, f) => acc + f.item.sizeBytes, 0)
    const { id: taskId, signal } = transferStore.addTask({
      kind: 'archive',
      label: zipName,
      bytesTotal: totalBytes,
      onRetry: () => get().downloadSelectionAsZip(selectedItems),
    })

    try {
      const packed: Array<{ path: string; data: Uint8Array }> = []
      let runningBytes = 0

      for (const entry of filesToZip) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
        const data = await downloadDriveItemBytes({
          messageId: entry.item.messageId!,
          onProgress: (dl) => transferStore.updateProgress(taskId, runningBytes + dl, totalBytes),
          abortSignal: signal,
        })
        runningBytes += data.byteLength
        packed.push({ path: entry.path, data })
      }

      const zipBytes = createZipArchive(packed, 6)
      transferStore.completeTask(taskId)
      triggerBrowserSave(new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' }), zipName)
      toast.success(`Downloaded "${zipName}" (${filesToZip.length} files)`)
    } catch (err) {
      const mapped = mapTelegramError(err)
      transferStore.failTask(taskId, mapped.message)
      if (mapped.code !== 'ABORTED') {
        toast.error(mapped.message)
      }
    }
  },

  compressItemsToZip: async (selectedItems, archiveName, level) => {
    const allItems = get().items
    const filesToZip: Array<{ item: DriveItem; path: string }> = []
    const visited = new Set<string>()

    const walk = (item: DriveItem, prefix: string) => {
      if (visited.has(item.id)) return
      visited.add(item.id)
      if (item.category === 'folder') {
        const children = allItems.filter((c) => !c.trashed && c.parentId === item.id)
        for (const child of children) {
          walk(child, prefix ? `${prefix}/${item.name}` : item.name)
        }
      } else if (item.messageId) {
        filesToZip.push({
          item,
          path: prefix ? `${prefix}/${item.name}` : item.name,
        })
      }
    }

    for (const item of selectedItems) {
      walk(item, '')
    }

    if (filesToZip.length === 0) {
      toast.error('Select at least one non-empty file or folder to compress.')
      return
    }

    const cleanZipName = archiveName.trim().endsWith('.zip')
      ? archiveName.trim()
      : `${archiveName.trim() || 'archive'}.zip`

    const transferStore = useTransferStore.getState()
    const totalBytes = filesToZip.reduce((acc, f) => acc + f.item.sizeBytes, 0)
    const { id: taskId, signal } = transferStore.addTask({
      kind: 'archive',
      label: `Compressing ${cleanZipName}`,
      bytesTotal: totalBytes,
      onRetry: () => get().compressItemsToZip(selectedItems, archiveName, level),
    })

    let archiveCompleted = false
    try {
      const packed: Array<{ path: string; data: Uint8Array }> = []
      let runningBytes = 0

      for (const entry of filesToZip) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
        const data = await downloadDriveItemBytes({
          messageId: entry.item.messageId!,
          onProgress: (dl) => transferStore.updateProgress(taskId, runningBytes + dl, totalBytes),
          abortSignal: signal,
        })
        runningBytes += data.byteLength
        packed.push({ path: entry.path, data })
      }

      const zipBytes = createZipArchive(packed, level)
      transferStore.completeTask(taskId)
      archiveCompleted = true
      await get().uploadRawBytes(zipBytes, cleanZipName, 'application/zip', get().currentFolderId)
      toast.success(`Compressed & uploaded "${cleanZipName}"`)
    } catch (err) {
      const mapped = mapTelegramError(err)
      if (!archiveCompleted) {
        transferStore.failTask(taskId, mapped.message)
      }
      if (mapped.code !== 'ABORTED') {
        toast.error(mapped.message)
      }
    }
  },

  saveEditedTextFile: async (item, newContent) => {
    const target = getTarget()
    if (!target || !item.messageId) return

    const oldOverride = get().manifest.overrides[String(item.messageId)]
    const bytes = new TextEncoder().encode(newContent)
    const newItem = await get().uploadRawBytes(
      bytes,
      item.name,
      item.mimeType || 'text/plain',
      item.parentId,
    )

    const nextOverrides = { ...get().manifest.overrides }
    if (newItem.messageId && (oldOverride?.starred || oldOverride?.description)) {
      const key = String(newItem.messageId)
      nextOverrides[key] = {
        ...nextOverrides[key],
        ...(oldOverride.starred ? { starred: true } : {}),
        ...(oldOverride.description ? { description: oldOverride.description } : {}),
      }
    }

    let deletedOld = false
    // Remove the superseded message if user has delete rights so no duplicate lingers
    if (target.canDeleteMessages) {
      try {
        await deleteTelegramMessagesPermanently(target, [item.messageId])
        delete nextOverrides[String(item.messageId)]
        deletedOld = true
      } catch {
        // Keep new file even if old message delete was skipped
      }
    }

    const needManifestSave =
      deletedOld || Boolean(newItem.messageId && (oldOverride?.starred || oldOverride?.description))

    if (needManifestSave) {
      const nextManifest: DriveManifest = {
        ...get().manifest,
        overrides: nextOverrides,
        updatedAt: Date.now(),
      }
      set((state) => ({
        manifest: nextManifest,
        items: getDriveItemsFromLiveMessages(target, nextManifest),
        viewerItemId: null,
        selectedIds: state.selectedIds.filter((s) => s !== item.id),
        inspectedItemId: state.inspectedItemId === item.id ? null : state.inspectedItemId,
      }))
      await persistDriveManifest(target, nextManifest)
    } else {
      set((state) => ({
        viewerItemId: null,
        selectedIds: state.selectedIds.filter((s) => s !== item.id),
        inspectedItemId: state.inspectedItemId === item.id ? null : state.inspectedItemId,
      }))
    }
    toast.success(`Saved changes to "${item.name}"`)
  },

  renameItem: async (id, newName) => {
    const target = getTarget()
    if (!target) return
    const clean = newName.trim()
    if (!clean) return

    const current = get().items.find((i) => i.id === id)
    if (!current) return

    let nextManifest: DriveManifest
    if (current.category === 'folder') {
      const now = new Date().toISOString()
      nextManifest = {
        ...get().manifest,
        folders: get().manifest.folders.map((f) =>
          f.id === id ? { ...f, name: clean, modifiedAt: now } : f,
        ),
        updatedAt: Date.now(),
      }
    } else if (current.messageId) {
      const key = String(current.messageId)
      nextManifest = {
        ...get().manifest,
        overrides: {
          ...get().manifest.overrides,
          [key]: { ...get().manifest.overrides[key], name: clean },
        },
        updatedAt: Date.now(),
      }
    } else {
      return
    }

    set({
      manifest: nextManifest,
      items: getDriveItemsFromLiveMessages(target, nextManifest),
    })
    await persistDriveManifest(target, nextManifest)
    toast.success(`Renamed to "${clean}"`)
  },

  moveItems: async (ids, targetParentId) => {
    const target = getTarget()
    if (!target || ids.length === 0) return

    const idSet = new Set(ids)
    // Prevent moving a folder into itself or its own descendant
    const blocked = collectDescendants(get().items, ids.filter((id) => id.startsWith('fld-'))).map(
      (d) => d.id,
    )
    if (targetParentId && (idSet.has(targetParentId) || blocked.includes(targetParentId))) {
      toast.error('Cannot move a folder inside itself.')
      return
    }

    const now = new Date().toISOString()
    const nextFolders = get().manifest.folders.map((f) =>
      idSet.has(f.id) ? { ...f, parentId: targetParentId, modifiedAt: now } : f,
    )
    const nextOverrides = { ...get().manifest.overrides }

    for (const item of get().items) {
      if (idSet.has(item.id) && item.messageId) {
        const key = String(item.messageId)
        nextOverrides[key] = { ...nextOverrides[key], parentId: targetParentId }
      }
    }

    const nextManifest: DriveManifest = {
      ...get().manifest,
      folders: nextFolders,
      overrides: nextOverrides,
      updatedAt: Date.now(),
    }

    set({
      manifest: nextManifest,
      items: getDriveItemsFromLiveMessages(target, nextManifest),
      selectedIds: [],
    })
    await persistDriveManifest(target, nextManifest)
    toast.success(`Moved ${ids.length} ${ids.length === 1 ? 'item' : 'items'}`)
  },

  copyToClipboard: (ids, mode) => {
    if (ids.length === 0) return
    set({ clipboard: { mode, itemIds: ids } })

    if (mode === 'copy' && ids.length === 1) {
      const targetItem = get().items.find((i) => i.id === ids[0])
      if (targetItem && targetItem.category !== 'folder') {
        const auth = useAuthStore.getState()
        const links = buildHostingLinks({
          item: targetItem,
          target: auth.storageTarget,
          baseUrl: auth.hostingRelayUrl,
        })
        const preferredUrl = links.rawDownloadUrl ?? links.rawInlineUrl ?? links.appOpenUrl
        void copyDriveItemToDeviceClipboard(targetItem, preferredUrl).then((res) => {
          if (res.target === 'image' || res.target === 'text') {
            toast.success(res.message)
          } else {
            toast.info(res.message)
          }
        })
        return
      }
    }

    toast.info(
      `${mode === 'cut' ? 'Cut' : 'Copied'} ${ids.length} ${ids.length === 1 ? 'item' : 'items'} — navigate to destination and paste`,
    )
  },

  pasteFromClipboard: async (targetParentId) => {
    const clipboard = get().clipboard
    const target = getTarget()
    if (!clipboard || !target) return

    if (clipboard.mode === 'cut') {
      await get().moveItems(clipboard.itemIds, targetParentId)
      set({ clipboard: null })
      return
    }

    // Copy mode: duplicate Telegram messages & folder trees into target folder
    let copiedCount = 0
    const allItemsSnapshot = get().items
    const copiedOverrides: Record<string, DriveManifest['overrides'][string]> = {}
    const visited = new Set<string>()

    const buildCopiedOverride = (
      source: DriveItem,
      destFolderId: string | null,
    ): DriveManifest['overrides'][string] | null => {
      const srcOverride = source.messageId
        ? get().manifest.overrides[String(source.messageId)]
        : undefined
      const next: DriveManifest['overrides'][string] = {}
      if (destFolderId) next.parentId = destFolderId
      if (srcOverride?.name) next.name = srcOverride.name
      if (srcOverride?.starred ?? source.starred) next.starred = true
      if (srcOverride?.description ?? source.description) {
        next.description = srcOverride?.description ?? source.description
      }
      return Object.keys(next).length > 0 ? next : null
    }

    const copyFolderRecursive = async (
      sourceFolder: DriveItem,
      destParentId: string | null,
      isRootSelection: boolean,
    ): Promise<void> => {
      if (visited.has(sourceFolder.id)) return
      visited.add(sourceFolder.id)

      const folderLabel = isRootSelection ? `${sourceFolder.name} (Copy)` : sourceFolder.name
      const newFolderId = await get().createFolder(folderLabel, destParentId)
      copiedCount += 1

      const children = allItemsSnapshot.filter(
        (c) => !c.trashed && c.parentId === sourceFolder.id,
      )
      for (const child of children) {
        if (child.category === 'folder') {
          await copyFolderRecursive(child, newFolderId, false)
        } else if (child.messageId) {
          const dup = await duplicateMessageInTarget(target, child.messageId, newFolderId)
          if (dup?.messageId) {
            const ov = buildCopiedOverride(child, newFolderId)
            if (ov) copiedOverrides[String(dup.messageId)] = ov
            copiedCount += 1
          }
        }
      }
    }

    try {
      for (const id of clipboard.itemIds) {
        const item = allItemsSnapshot.find((i) => i.id === id)
        if (!item) continue
        if (item.category === 'folder') {
          await copyFolderRecursive(item, targetParentId, true)
        } else if (item.messageId) {
          const dup = await duplicateMessageInTarget(target, item.messageId, targetParentId)
          if (dup?.messageId) {
            const ov = buildCopiedOverride(item, targetParentId)
            if (ov) copiedOverrides[String(dup.messageId)] = ov
            copiedCount += 1
          }
        }
      }
    } catch (err) {
      toast.error(mapTelegramError(err).message)
    }

    const latestManifest = get().manifest
    const nextManifest: DriveManifest = {
      ...latestManifest,
      overrides: {
        ...latestManifest.overrides,
        ...copiedOverrides,
      },
      updatedAt: Date.now(),
    }
    set({
      manifest: nextManifest,
      items: getDriveItemsFromLiveMessages(target, nextManifest),
      clipboard: copiedCount > 0 ? null : clipboard,
    })
    if (Object.keys(copiedOverrides).length > 0) {
      await persistDriveManifest(target, nextManifest)
    }
    if (copiedCount > 0) {
      toast.success(`Pasted ${copiedCount} ${copiedCount === 1 ? 'item' : 'items'}`)
    }
  },

  toggleStar: async (id) => {
    const current = get().items.find((i) => i.id === id)
    if (!current) return
    await get().starItems([id], !current.starred)
  },

  starItems: async (ids, starred) => {
    const target = getTarget()
    if (!target || ids.length === 0) return

    const idSet = new Set(ids)
    const nextFolders = get().manifest.folders.map((f) =>
      idSet.has(f.id) ? { ...f, starred } : f,
    )
    const nextOverrides = { ...get().manifest.overrides }
    for (const item of get().items) {
      if (idSet.has(item.id) && item.messageId) {
        const key = String(item.messageId)
        nextOverrides[key] = { ...nextOverrides[key], starred }
      }
    }

    const nextManifest: DriveManifest = {
      ...get().manifest,
      folders: nextFolders,
      overrides: nextOverrides,
      updatedAt: Date.now(),
    }
    set({
      manifest: nextManifest,
      items: getDriveItemsFromLiveMessages(target, nextManifest),
    })
    await persistDriveManifest(target, nextManifest)
  },

  trashItems: async (ids) => {
    const target = getTarget()
    if (!target || ids.length === 0) return

    const idSet = new Set(ids)
    const nextFolders = get().manifest.folders.map((f) =>
      idSet.has(f.id) ? { ...f, trashed: true } : f,
    )
    const nextOverrides = { ...get().manifest.overrides }
    for (const item of get().items) {
      if (idSet.has(item.id) && item.messageId) {
        const key = String(item.messageId)
        nextOverrides[key] = { ...nextOverrides[key], trashed: true }
      }
    }

    const nextManifest: DriveManifest = {
      ...get().manifest,
      folders: nextFolders,
      overrides: nextOverrides,
      updatedAt: Date.now(),
    }
    set((state) => ({
      manifest: nextManifest,
      items: getDriveItemsFromLiveMessages(target, nextManifest),
      selectedIds: state.selectedIds.filter((s) => !idSet.has(s)),
    }))
    await persistDriveManifest(target, nextManifest)
    toast.success(`Moved ${ids.length} ${ids.length === 1 ? 'item' : 'items'} to Trash`)
  },

  restoreItems: async (ids) => {
    const target = getTarget()
    if (!target || ids.length === 0) return

    const idSet = new Set(ids)
    const nextFolders = get().manifest.folders.map((f) =>
      idSet.has(f.id) ? { ...f, trashed: false } : f,
    )
    const nextOverrides = { ...get().manifest.overrides }
    for (const item of get().items) {
      if (idSet.has(item.id) && item.messageId) {
        const key = String(item.messageId)
        nextOverrides[key] = { ...nextOverrides[key], trashed: false }
      }
    }

    const nextManifest: DriveManifest = {
      ...get().manifest,
      folders: nextFolders,
      overrides: nextOverrides,
      updatedAt: Date.now(),
    }
    set((state) => ({
      manifest: nextManifest,
      items: getDriveItemsFromLiveMessages(target, nextManifest),
      selectedIds: state.selectedIds.filter((s) => !idSet.has(s)),
    }))
    await persistDriveManifest(target, nextManifest)
    toast.success(`Restored ${ids.length} ${ids.length === 1 ? 'item' : 'items'}`)
  },

  deletePermanently: async (ids) => {
    const target = getTarget()
    if (!target || ids.length === 0) return

    const folderIds = ids.filter((id) => id.startsWith('fld-'))
    const descendants = collectDescendants(get().items, folderIds)
    const allToDelete = new Set([...ids, ...descendants.map((d) => d.id)])

    const messageIdsToDelete: number[] = []
    for (const item of get().items) {
      if (allToDelete.has(item.id) && item.messageId) {
        messageIdsToDelete.push(item.messageId)
      }
    }

    if (messageIdsToDelete.length > 0) {
      if (!target.canDeleteMessages) {
        toast.error(
          'This Telegram storage location does not allow deleting messages permanently.',
        )
        return
      }
      await deleteTelegramMessagesPermanently(target, messageIdsToDelete)
    }

    const nextFolders = get().manifest.folders.filter((f) => !allToDelete.has(f.id))
    const nextOverrides = { ...get().manifest.overrides }
    for (const msgId of messageIdsToDelete) {
      delete nextOverrides[String(msgId)]
    }

    const nextManifest: DriveManifest = {
      ...get().manifest,
      folders: nextFolders,
      overrides: nextOverrides,
      updatedAt: Date.now(),
    }
    set((state) => ({
      manifest: nextManifest,
      items: getDriveItemsFromLiveMessages(target, nextManifest),
      selectedIds: state.selectedIds.filter((s) => !allToDelete.has(s)),
      inspectedItemId:
        state.inspectedItemId && allToDelete.has(state.inspectedItemId)
          ? null
          : state.inspectedItemId,
      viewerItemId:
        state.viewerItemId && allToDelete.has(state.viewerItemId)
          ? null
          : state.viewerItemId,
    }))
    await persistDriveManifest(target, nextManifest)
    toast.success('Deleted permanently from Telegram')
  },

  updateItemDescription: async (id, description) => {
    const target = getTarget()
    if (!target) return
    const item = get().items.find((i) => i.id === id)
    if (!item || !item.messageId) return

    const key = String(item.messageId)
    const nextManifest: DriveManifest = {
      ...get().manifest,
      overrides: {
        ...get().manifest.overrides,
        [key]: { ...get().manifest.overrides[key], description },
      },
      updatedAt: Date.now(),
    }
    set({
      manifest: nextManifest,
      items: getDriveItemsFromLiveMessages(target, nextManifest),
    })
    await persistDriveManifest(target, nextManifest)
    toast.success('Updated item notes')
  },

  resetWorkspace: () => {
    activeSyncGeneration += 1
    clearDriveRuntimeCache()
    set({
      items: [],
      manifest: EMPTY_MANIFEST,
      activeSection: 'files',
      currentFolderId: null,
      searchQuery: '',
      filterCategory: 'all',
      selectedIds: [],
      inspectedItemId: null,
      detailsOpen: false,
      mobileNavOpen: false,
      syncError: null,
      lastSyncedAt: null,
      clipboard: null,
      viewerItemId: null,
      hostItemIds: [],
      targetPickerOpen: false,
    })
  },
}))
