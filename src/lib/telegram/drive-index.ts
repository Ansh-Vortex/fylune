import {
  extractExtension,
  inferFileCategory,
  type DriveItem,
} from '@/features/files/types'
import { SHARE_POST_TAG, type PublicShareBundle } from '@/lib/files/share-bundle'
import type { DriveManifest, StorageTarget } from '@/lib/storage/idb-vault'

export const INDEX_TAG = '#fylune_index_v1'
export const ACCOUNT_TAG = '#fylune_account_v1'
export const INDEX_FILENAME = 'fylune-index.json'
export const MAX_TEXT_MANIFEST_CHARS = 3700

export interface RawTelegramMediaEntry {
  messageId: number
  rawName: string
  mimeType: string
  sizeBytes: number
  createdAtIso: string
  modifiedAtIso: string
  width?: number
  height?: number
  duration?: number
  thumbUrl?: string | null
  telegramLink?: string | null
  captionText?: string
}

export interface PublishedShareRecord {
  messageId: number
  chatId: string
  title: string
  fileCount: number | null
  totalBytes: number | null
  createdAt: number
  kind: 'text' | 'document'
}

export function emptyManifest(now = Date.now()): DriveManifest {
  return {
    v: 1,
    folders: [],
    overrides: {},
    updatedAt: now,
  }
}

export function parseManifestJson(raw: string): DriveManifest | null {
  try {
    const trimmed = raw.startsWith(INDEX_TAG)
      ? raw.slice(INDEX_TAG.length).trim()
      : raw.trim()
    if (!trimmed) return null

    const parsed = JSON.parse(trimmed) as Partial<DriveManifest>
    if (
      parsed &&
      parsed.v === 1 &&
      Array.isArray(parsed.folders) &&
      typeof parsed.overrides === 'object' &&
      parsed.overrides !== null &&
      !Array.isArray(parsed.overrides)
    ) {
      return {
        v: 1,
        folders: parsed.folders,
        overrides: parsed.overrides,
        updatedAt:
          typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
            ? parsed.updatedAt
            : Date.now(),
      }
    }
    return null
  } catch {
    return null
  }
}

export function selectPreferredManifest(
  remote: DriveManifest | null,
  local: DriveManifest | null,
): DriveManifest {
  if (remote && (!local || remote.updatedAt >= local.updatedAt)) {
    return remote
  }
  return local ?? emptyManifest()
}

export function parsePublishedShareBundleText(raw: string): PublicShareBundle | null {
  try {
    const trimmed = raw.trim()
    const payloadStr = trimmed.startsWith(SHARE_POST_TAG)
      ? trimmed.slice(SHARE_POST_TAG.length).trim()
      : trimmed
    if (!payloadStr.startsWith('{')) return null

    const parsed = JSON.parse(payloadStr) as Partial<PublicShareBundle>
    if (
      !parsed ||
      parsed.v !== 1 ||
      typeof parsed.c !== 'string' ||
      !/^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(parsed.c) ||
      !Array.isArray(parsed.f) ||
      parsed.f.length === 0
    ) {
      return null
    }

    const files = parsed.f.filter(
      (entry) =>
        Boolean(entry) &&
        typeof entry.id === 'number' &&
        Number.isInteger(entry.id) &&
        entry.id > 0 &&
        typeof entry.n === 'string' &&
        entry.n.trim().length > 0 &&
        typeof entry.s === 'number' &&
        Number.isFinite(entry.s) &&
        entry.s >= 0,
    )
    if (files.length === 0) return null

    return {
      v: 1,
      c: parsed.c,
      t:
        typeof parsed.t === 'string' && parsed.t.trim()
          ? parsed.t.trim()
          : files.length === 1
            ? (files[0]?.n ?? 'Shared File')
            : `${files.length} Shared Files`,
      d: typeof parsed.d === 'number' && Number.isFinite(parsed.d) ? parsed.d : Date.now(),
      f: files.map((entry) => ({
        id: entry.id,
        n: entry.n,
        s: entry.s,
        m: typeof entry.m === 'string' && entry.m ? entry.m : 'application/octet-stream',
        ...(typeof entry.p === 'string' && entry.p.trim() ? { p: entry.p.trim() } : {}),
      })),
    }
  } catch {
    return null
  }
}

const API_FOLDER_TAG = '#fylune_folder:'

export function parseApiFolderCaption(captionText?: string): {
  folderId: string | null
  cleanCaption?: string
} {
  if (!captionText) return { folderId: null }
  const firstNewline = captionText.indexOf('\n')
  const firstLine = (firstNewline >= 0 ? captionText.slice(0, firstNewline) : captionText).trim()
  if (!firstLine.startsWith(API_FOLDER_TAG)) {
    return { folderId: null, cleanCaption: captionText }
  }
  const folderId = firstLine.slice(API_FOLDER_TAG.length).trim()
  const rest = firstNewline >= 0 ? captionText.slice(firstNewline + 1).trim() : ''
  return {
    folderId: /^[A-Za-z0-9_-]{3,80}$/.test(folderId) ? folderId : null,
    cleanCaption: rest || undefined,
  }
}

export function applyManifestToMediaEntries(
  entries: RawTelegramMediaEntry[],
  target: Pick<StorageTarget, 'kind'>,
  manifest: DriveManifest,
): DriveItem[] {
  const isSharedTarget =
    target.kind === 'channel' || target.kind === 'supergroup' || target.kind === 'group'
  const knownFolderIds = new Set(manifest.folders.map((f) => f.id))

  const fileItems: DriveItem[] = entries.map((entry) => {
    const override = manifest.overrides[String(entry.messageId)]
    const { folderId: apiFolderId, cleanCaption } = parseApiFolderCaption(entry.captionText)
    const fallbackParentId = apiFolderId && knownFolderIds.has(apiFolderId) ? apiFolderId : null
    const finalName = override?.name?.trim() || entry.rawName
    const extension = extractExtension(finalName)
    const category = inferFileCategory(finalName, entry.mimeType)

    return {
      id: `msg-${entry.messageId}`,
      messageId: entry.messageId,
      parentId: override?.parentId !== undefined ? override.parentId : fallbackParentId,
      name: finalName,
      category,
      extension,
      mimeType: entry.mimeType,
      sizeBytes: entry.sizeBytes,
      createdAt: entry.createdAtIso,
      modifiedAt: entry.modifiedAtIso,
      starred: Boolean(override?.starred),
      shared: isSharedTarget,
      trashed: Boolean(override?.trashed),
      width: entry.width,
      height: entry.height,
      duration: entry.duration,
      thumbUrl: entry.thumbUrl ?? null,
      telegramLink: entry.telegramLink ?? null,
      description: override?.description ?? cleanCaption,
    }
  })

  const folderItems: DriveItem[] = manifest.folders.map((folder) => ({
    id: folder.id,
    parentId: folder.parentId,
    name: folder.name,
    category: 'folder',
    extension: null,
    mimeType: 'inode/directory',
    sizeBytes: 0,
    createdAt: folder.createdAt,
    modifiedAt: folder.modifiedAt,
    starred: Boolean(folder.starred),
    shared: false,
    trashed: Boolean(folder.trashed),
    itemCount: 0,
  }))

  const all = [...folderItems, ...fileItems]

  const childCounts = new Map<string, number>()
  for (const item of all) {
    if (!item.trashed && item.parentId) {
      childCounts.set(item.parentId, (childCounts.get(item.parentId) ?? 0) + 1)
    }
  }

  return all.map((item) =>
    item.category === 'folder'
      ? { ...item, itemCount: childCounts.get(item.id) ?? 0 }
      : item,
  )
}
