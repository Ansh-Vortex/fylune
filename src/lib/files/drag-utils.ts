import type * as React from 'react'

export const FYLUNE_DRAG_MIME = 'application/x-fylune-items'

export function startDriveItemDrag(
  e: React.DragEvent,
  itemId: string,
  selectedIds: string[],
): void {
  const ids = selectedIds.includes(itemId) && selectedIds.length > 0 ? selectedIds : [itemId]
  e.dataTransfer.setData(FYLUNE_DRAG_MIME, JSON.stringify(ids))
  e.dataTransfer.effectAllowed = 'move'
}

export function isInternalDriveDrag(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer.types).includes(FYLUNE_DRAG_MIME)
}

export function parseDraggedItemIds(e: React.DragEvent): string[] {
  const raw = e.dataTransfer.getData(FYLUNE_DRAG_MIME)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)
    }
    return []
  } catch {
    return []
  }
}
