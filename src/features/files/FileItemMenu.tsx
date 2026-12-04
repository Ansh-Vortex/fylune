import {
  Archive,
  Copy,
  Download,
  Eye,
  FolderInput,
  FolderOpen,
  Info,
  Pencil,
  RotateCcw,
  Scissors,
  Share2,
  Star,
  Trash2,
} from 'lucide-react'
import {
  ContextMenuItem,
  ContextMenuSeparator,
} from '@/components/ui/context-menu'
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { isSupportedArchiveItem, type DriveItem } from './types'

interface FileItemMenuProps {
  item: DriveItem
  variant: 'context' | 'dropdown'
}

export function FileItemMenu({ item, variant }: FileItemMenuProps) {
  const storageTarget = useAuthStore((s) => s.storageTarget)
  const openFolder = useWorkspaceStore((s) => s.openFolder)
  const openViewer = useWorkspaceStore((s) => s.openViewer)
  const inspectItem = useWorkspaceStore((s) => s.inspectItem)
  const downloadItem = useWorkspaceStore((s) => s.downloadItem)
  const downloadSelectionAsZip = useWorkspaceStore((s) => s.downloadSelectionAsZip)
  const toggleStar = useWorkspaceStore((s) => s.toggleStar)
  const trashItems = useWorkspaceStore((s) => s.trashItems)
  const restoreItems = useWorkspaceStore((s) => s.restoreItems)
  const copyToClipboard = useWorkspaceStore((s) => s.copyToClipboard)
  const setRenameItemId = useWorkspaceStore((s) => s.setRenameItemId)
  const setMoveItemIds = useWorkspaceStore((s) => s.setMoveItemIds)
  const setCompressItemIds = useWorkspaceStore((s) => s.setCompressItemIds)
  const setDeletePermanentIds = useWorkspaceStore((s) => s.setDeletePermanentIds)
  const setHostItemId = useWorkspaceStore((s) => s.setHostItemId)

  const Item = variant === 'context' ? ContextMenuItem : DropdownMenuItem
  const Separator = variant === 'context' ? ContextMenuSeparator : DropdownMenuSeparator

  const isFolder = item.category === 'folder'
  const isArchive = isSupportedArchiveItem(item)

  // Defer opening nested modal dialogs until Radix finishes dismissing the menu so body pointer-events never get stuck
  const deferModal = (fn: () => void) => {
    window.setTimeout(fn, 16)
  }

  return (
    <>
      {isFolder && !item.trashed ? (
        <Item onSelect={() => openFolder(item.id)}>
          <FolderOpen />
          Open folder
        </Item>
      ) : !isFolder ? (
        <Item onSelect={() => deferModal(() => openViewer(item.id))}>
          {isArchive ? <Archive /> : <Eye />}
          {isArchive ? 'Browse / Extract archive' : 'Open preview'}
        </Item>
      ) : null}

      <Item onSelect={() => inspectItem(item.id, true)}>
        <Info />
        Properties &amp; checksum
      </Item>

      {!item.trashed && (
        <>
          <Item
            onSelect={() => {
              if (isFolder) {
                void downloadSelectionAsZip([item])
              } else {
                void downloadItem(item)
              }
            }}
          >
            <Download />
            {isFolder ? 'Download as .zip' : 'Download'}
          </Item>

          <Item onSelect={() => deferModal(() => setCompressItemIds([item.id]))}>
            <Archive />
            Compress to .zip
          </Item>

          {(item.messageId || isFolder) && (
            <Item onSelect={() => deferModal(() => setHostItemId(item.id))}>
              <Share2 />
              {isFolder ? 'Share folder link' : 'Share link'}
            </Item>
          )}

          <Separator />

          <Item onSelect={() => copyToClipboard([item.id], 'cut')}>
            <Scissors />
            Cut
          </Item>

          <Item onSelect={() => copyToClipboard([item.id], 'copy')}>
            <Copy />
            Copy
          </Item>

          <Item onSelect={() => deferModal(() => setMoveItemIds([item.id]))}>
            <FolderInput />
            Move to…
          </Item>

          <Item onSelect={() => deferModal(() => setRenameItemId(item.id))}>
            <Pencil />
            Rename
          </Item>

          <Item onSelect={() => void toggleStar(item.id)}>
            <Star className={item.starred ? 'fill-current text-amber-500' : undefined} />
            {item.starred ? 'Remove from Starred' : 'Add to Starred'}
          </Item>
        </>
      )}

      <Separator />

      {item.trashed ? (
        <>
          <Item onSelect={() => void restoreItems([item.id])}>
            <RotateCcw />
            Restore
          </Item>
          {(!item.messageId || storageTarget?.canDeleteMessages) && (
            <Item destructive onSelect={() => deferModal(() => setDeletePermanentIds([item.id]))}>
              <Trash2 />
              Delete permanently
            </Item>
          )}
        </>
      ) : (
        <Item destructive onSelect={() => void trashItems([item.id])}>
          <Trash2 />
          Move to Trash
        </Item>
      )}
    </>
  )
}
