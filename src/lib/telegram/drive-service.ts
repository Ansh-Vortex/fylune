import {
  Audio,
  Document,
  Photo,
  Thumbnail,
  Video,
  Voice,
  type Message,
} from '@mtcute/web'
import {
  extractExtension,
  inferFileCategory,
  type DriveItem,
} from '@/features/files/types'
import { guessMimeFromName } from '@/lib/files/archive-utils'
import {
  clearAllPersistentMediaCache,
  clearMemoryMediaCache,
  getCachedMediaBytes,
  makeMediaCacheKey,
  peekMemoryMediaCache,
  putCachedMediaBytes,
} from '@/lib/files/media-cache'
import { SHARE_POST_TAG, type PublicShareBundle } from '@/lib/files/share-bundle'
import {
  idbVault,
  type DriveManifest,
  type StorageTarget,
} from '@/lib/storage/idb-vault'
import { getActiveTelegramClient } from './client-manager'

const INDEX_TAG = '#fylune_index_v1'
const ACCOUNT_TAG = '#fylune_account_v1'
const INDEX_FILENAME = 'fylune-index.json'
const MAX_TEXT_MANIFEST_CHARS = 3700

const liveMessages = new Map<number, Message>()
const thumbCache = new Map<number, string>()
const inFlightThumbs = new Map<number, Promise<string | null>>()
let activeManifestMessageId: number | null = null
let activeManifestKind: 'text' | 'document' | null = null
let activeTargetKey: string | null = null
let activeAccountUserId = 0
let manifestPersistQueue: Promise<void> = Promise.resolve()

function makeTargetKey(target: StorageTarget): string {
  return String(target.peerId)
}

export function clearDriveRuntimeCache(): void {
  liveMessages.clear()
  inFlightThumbs.clear()
  clearMemoryMediaCache()
  for (const url of thumbCache.values()) {
    URL.revokeObjectURL(url)
  }
  thumbCache.clear()
  activeManifestMessageId = null
  activeManifestKind = null
  activeTargetKey = null
  activeAccountUserId = 0
}

export { clearAllPersistentMediaCache }

function emptyManifest(): DriveManifest {
  return {
    v: 1,
    folders: [],
    overrides: {},
    updatedAt: Date.now(),
  }
}

function parseManifestJson(raw: string): DriveManifest | null {
  try {
    const trimmed = raw.startsWith(INDEX_TAG)
      ? raw.slice(INDEX_TAG.length).trim()
      : raw.trim()
    const parsed = JSON.parse(trimmed) as Partial<DriveManifest>
    if (parsed && parsed.v === 1 && Array.isArray(parsed.folders) && typeof parsed.overrides === 'object' && parsed.overrides !== null) {
      return {
        v: 1,
        folders: parsed.folders,
        overrides: parsed.overrides,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      }
    }
    return null
  } catch {
    return null
  }
}

function safeMessageLink(msg: Message, target: StorageTarget): string | null {
  if (target.kind !== 'channel' && target.kind !== 'supergroup' && target.kind !== 'group') {
    return null
  }
  try {
    return msg.link
  } catch {
    return null
  }
}

function messageToDriveItem(
  msg: Message,
  target: StorageTarget,
  manifest: DriveManifest,
): DriveItem | null {
  const media = msg.media
  if (!media) return null

  let rawName: string
  let mimeType: string
  let sizeBytes: number
  let width: number | undefined
  let height: number | undefined
  let duration: number | undefined

  if (media instanceof Document) {
    if (media.fileName === INDEX_FILENAME && msg.text.startsWith(INDEX_TAG)) {
      return null
    }
    rawName = media.fileName || `document-${msg.id}`
    mimeType = media.mimeType || guessMimeFromName(rawName)
    sizeBytes = media.fileSize ?? 0
  } else if (media instanceof Video) {
    rawName = media.fileName || `video-${msg.id}.mp4`
    mimeType = media.mimeType || 'video/mp4'
    sizeBytes = media.fileSize ?? 0
    width = media.width || undefined
    height = media.height || undefined
    duration = media.duration || undefined
  } else if (media instanceof Audio) {
    rawName = media.fileName || `${media.title || `audio-${msg.id}`}.mp3`
    mimeType = media.mimeType || 'audio/mpeg'
    sizeBytes = media.fileSize ?? 0
    duration = media.duration || undefined
  } else if (media instanceof Voice) {
    rawName = `voice-${msg.id}.ogg`
    mimeType = media.mimeType || 'audio/ogg'
    sizeBytes = media.fileSize ?? 0
    duration = media.duration || undefined
  } else if (media instanceof Photo) {
    rawName = `photo-${msg.id}.jpg`
    mimeType = 'image/jpeg'
    sizeBytes = media.fileSize ?? 0
    width = media.width || undefined
    height = media.height || undefined
  } else {
    return null
  }

  const override = manifest.overrides[String(msg.id)]
  const finalName = override?.name?.trim() || rawName
  const extension = extractExtension(finalName)
  const category = inferFileCategory(finalName, mimeType)
  const isoDate = msg.date.toISOString()

  return {
    id: `msg-${msg.id}`,
    messageId: msg.id,
    parentId: override?.parentId ?? null,
    name: finalName,
    category,
    extension,
    mimeType,
    sizeBytes,
    createdAt: isoDate,
    modifiedAt: msg.editDate ? msg.editDate.toISOString() : isoDate,
    starred: Boolean(override?.starred),
    shared: target.kind === 'channel' || target.kind === 'supergroup' || target.kind === 'group',
    trashed: Boolean(override?.trashed),
    width,
    height,
    duration,
    thumbUrl: thumbCache.get(msg.id) ?? null,
    telegramLink: safeMessageLink(msg, target),
    description: override?.description ?? (msg.text && !msg.text.startsWith(INDEX_TAG) ? msg.text : undefined),
  }
}

export function buildDriveItems(
  messages: Message[],
  target: StorageTarget,
  manifest: DriveManifest,
): DriveItem[] {
  const fileItems: DriveItem[] = []
  for (const msg of messages) {
    const item = messageToDriveItem(msg, target, manifest)
    if (item) fileItems.push(item)
  }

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

  // Compute direct non-trashed item counts for folders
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

export interface SyncDriveResult {
  items: DriveItem[]
  manifest: DriveManifest
  scannedMessages: number
}

async function extractManifestFromMessage(
  client: NonNullable<ReturnType<typeof getActiveTelegramClient>>,
  msg: Message,
): Promise<{ manifest: DriveManifest; kind: 'text' | 'document' } | null> {
  if (!msg.text.startsWith(INDEX_TAG)) return null
  if (msg.media instanceof Document && msg.media.fileName === INDEX_FILENAME) {
    try {
      const bytes = await client.downloadAsBuffer(msg.media)
      const parsed = parseManifestJson(new TextDecoder().decode(bytes))
      if (parsed) return { manifest: parsed, kind: 'document' }
    } catch {
      return null
    }
    return null
  }
  const parsed = parseManifestJson(msg.text)
  return parsed ? { manifest: parsed, kind: 'text' } : null
}

async function getCurrentAccountUserId(): Promise<number> {
  const client = getActiveTelegramClient()
  if (!client) return 0
  try {
    const cached = await client.storage.self.fetch()
    if (cached?.userId) return cached.userId
    const me = await client.getMe()
    return me.id
  } catch {
    return 0
  }
}

export async function syncTelegramDrive(
  target: StorageTarget,
  options?: { limit?: number },
): Promise<SyncDriveResult> {
  const client = getActiveTelegramClient()
  if (!client) throw new Error('Telegram client is not connected.')

  const key = makeTargetKey(target)
  if (activeTargetKey !== key) {
    clearDriveRuntimeCache()
    activeTargetKey = key
  }

  // Ensure peer access hash is known on a fresh browser/device
  if (target.peerId !== 'me') {
    try {
      await client.getChat(target.peerId)
    } catch {
      for await (const _dialog of client.iterDialogs({ limit: 100 })) {
        if (_dialog.peer.id === target.peerId) break
      }
    }
  }

  let foundManifest: DriveManifest | null = null
  let foundManifestMsgId: number | null = null
  let foundManifestKind: 'text' | 'document' | null = null

  // Search specifically for the manifest first so it's always found even if history > 1,000 items
  try {
    const indexHits = await client.searchMessages({
      chatId: target.peerId,
      query: INDEX_TAG,
      limit: 8,
    })
    for (const msg of indexHits) {
      const extracted = await extractManifestFromMessage(client, msg)
      if (extracted && (!foundManifest || extracted.manifest.updatedAt >= foundManifest.updatedAt)) {
        foundManifest = extracted.manifest
        foundManifestMsgId = msg.id
        foundManifestKind = extracted.kind
      }
    }
  } catch {
    // Fallback to checking during iterHistory below
  }

  const limit = options?.limit ?? 1000
  const mediaMessages: Message[] = []
  const nextLiveMessages = new Map<number, Message>()

  for await (const msg of client.iterHistory(target.peerId, { limit })) {
    if (msg.text.startsWith(ACCOUNT_TAG) || msg.text.startsWith(SHARE_POST_TAG)) {
      continue
    }

    if (msg.text.startsWith(INDEX_TAG)) {
      const extracted = await extractManifestFromMessage(client, msg)
      if (extracted && (!foundManifest || extracted.manifest.updatedAt > foundManifest.updatedAt)) {
        foundManifest = extracted.manifest
        foundManifestMsgId = msg.id
        foundManifestKind = extracted.kind
      }
      continue
    }

    if (msg.media) {
      nextLiveMessages.set(msg.id, msg)
      mediaMessages.push(msg)
    }
  }

  if (activeTargetKey !== key) {
    throw new Error('Storage target changed during sync.')
  }

  liveMessages.clear()
  for (const [id, msg] of nextLiveMessages.entries()) {
    liveMessages.set(id, msg)
  }
  for (const [thumbId, url] of thumbCache.entries()) {
    if (!nextLiveMessages.has(thumbId)) {
      URL.revokeObjectURL(url)
      thumbCache.delete(thumbId)
    }
  }

  const accountUserId = await getCurrentAccountUserId()
  activeAccountUserId = accountUserId
  const rawCached = await idbVault.get('localDriveManifest')
  const scopedCached =
    rawCached &&
    typeof rawCached === 'object' &&
    'accountUserId' in rawCached &&
    rawCached.accountUserId === accountUserId &&
    rawCached.targetPeerId === key
      ? rawCached.manifest
      : null

  const manifest =
    foundManifest && (!scopedCached || foundManifest.updatedAt >= scopedCached.updatedAt)
      ? foundManifest
      : scopedCached ?? emptyManifest()

  activeManifestMessageId = foundManifestMsgId
  activeManifestKind = foundManifestKind

  await idbVault.set('localDriveManifest', {
    accountUserId,
    targetPeerId: key,
    manifest,
  })

  const items = buildDriveItems(mediaMessages, target, manifest)
  return {
    items,
    manifest,
    scannedMessages: mediaMessages.length,
  }
}

async function performPersistDriveManifest(
  target: StorageTarget,
  manifest: DriveManifest,
): Promise<void> {
  const nextManifest: DriveManifest = {
    ...manifest,
    updatedAt: Date.now(),
  }
  const accountUserId = await getCurrentAccountUserId()
  await idbVault.set('localDriveManifest', {
    accountUserId,
    targetPeerId: makeTargetKey(target),
    manifest: nextManifest,
  })

  const client = getActiveTelegramClient()
  if (!client || !target.canPost) return

  const serialized = JSON.stringify(nextManifest)
  const textPayload = `${INDEX_TAG}\n${serialized}`
  const previousMsgId = activeManifestMessageId

  try {
    if (textPayload.length <= MAX_TEXT_MANIFEST_CHARS) {
      if (activeManifestMessageId && activeManifestKind === 'text') {
        try {
          await client.editMessage({
            chatId: target.peerId,
            message: activeManifestMessageId,
            text: textPayload,
          })
          return
        } catch {
          // Fall through and send a fresh manifest message if edit failed
        }
      }

      const sent = await client.sendText(target.peerId, textPayload)
      activeManifestMessageId = sent.id
      activeManifestKind = 'text'
      if (previousMsgId && previousMsgId !== sent.id && target.canDeleteMessages) {
        void client.deleteMessagesById(target.peerId, [previousMsgId], { revoke: true }).catch(() => undefined)
      }
      return
    }

    const bytes = new TextEncoder().encode(serialized)
    const file = new File([bytes], INDEX_FILENAME, { type: 'application/json' })
    const sent = await client.sendMedia(target.peerId, {
      type: 'document',
      file,
      fileName: INDEX_FILENAME,
      fileMime: 'application/json',
      caption: INDEX_TAG,
    })
    activeManifestMessageId = sent.id
    activeManifestKind = 'document'
    if (previousMsgId && previousMsgId !== sent.id && target.canDeleteMessages) {
      void client.deleteMessagesById(target.peerId, [previousMsgId], { revoke: true }).catch(() => undefined)
    }
  } catch {
    // Local IndexedDB manifest already saved; non-fatal if remote sync is rate-limited
  }
}

export function persistDriveManifest(
  target: StorageTarget,
  manifest: DriveManifest,
): Promise<void> {
  const nextRun = manifestPersistQueue
    .catch(() => undefined)
    .then(() => performPersistDriveManifest(target, manifest))
  manifestPersistQueue = nextRun
  return nextRun
}

export function getLiveMessage(messageId: number | undefined): Message | null {
  if (!messageId) return null
  return liveMessages.get(messageId) ?? null
}

export function getDriveItemsFromLiveMessages(
  target: StorageTarget,
  manifest: DriveManifest,
): DriveItem[] {
  return buildDriveItems(Array.from(liveMessages.values()), target, manifest)
}

export async function uploadFileToTelegram(params: {
  target: StorageTarget
  file: File | Blob
  fileName: string
  mimeType: string
  parentId: string | null
  caption?: string
  onProgress?: (uploaded: number, total: number) => void
  abortSignal?: AbortSignal
}): Promise<{ message: Message; item: DriveItem }> {
  const client = getActiveTelegramClient()
  if (!client) throw new Error('Telegram client is not connected.')

  const mime = params.mimeType || guessMimeFromName(params.fileName)
  const lower = params.fileName.toLowerCase()
  const isStreamableVideo =
    mime.startsWith('video/') && (lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.m4v'))
  const isAudio =
    mime.startsWith('audio/') && (lower.endsWith('.mp3') || lower.endsWith('.m4a') || lower.endsWith('.flac') || lower.endsWith('.ogg'))

  const media = isStreamableVideo
    ? {
        type: 'video' as const,
        file: params.file,
        fileName: params.fileName,
        fileMime: mime,
        supportsStreaming: true,
        caption: params.caption,
      }
    : isAudio
      ? {
          type: 'audio' as const,
          file: params.file,
          fileName: params.fileName,
          fileMime: mime,
          caption: params.caption,
        }
      : {
          type: 'document' as const,
          file: params.file,
          fileName: params.fileName,
          fileMime: mime,
          caption: params.caption,
        }

  const msg = await client.sendMedia(params.target.peerId, media, {
    progressCallback: params.onProgress,
    abortSignal: params.abortSignal,
  })

  liveMessages.set(msg.id, msg)

  // Cache freshly uploaded bytes locally so immediate playback uses 0 internet
  if (params.file.size <= 80 * 1024 * 1024) {
    try {
      const acctId = activeAccountUserId || (await getCurrentAccountUserId())
      activeAccountUserId = acctId
      const targetKey = makeTargetKey(params.target)
      const bytes = new Uint8Array(await params.file.arrayBuffer())
      void putCachedMediaBytes(makeMediaCacheKey(acctId, targetKey, msg.id), bytes)
    } catch {
      // Cache write failure is non-fatal
    }
  }

  const tempManifest = emptyManifest()
  if (params.parentId) {
    tempManifest.overrides[String(msg.id)] = { parentId: params.parentId }
  }
  const built = messageToDriveItem(msg, params.target, tempManifest)
  if (!built) {
    throw new Error('Uploaded message did not contain readable media metadata.')
  }

  return { message: msg, item: built }
}

export function peekCachedDriveItemBytes(messageId: number | undefined): Uint8Array | null {
  if (!messageId) return null
  return peekMemoryMediaCache(makeMediaCacheKey(activeAccountUserId, activeTargetKey ?? 'me', messageId))
}

export async function downloadDriveItemBytes(params: {
  messageId: number
  onProgress?: (downloaded: number, total: number) => void
  abortSignal?: AbortSignal
}): Promise<Uint8Array> {
  const acctId = activeAccountUserId || (await getCurrentAccountUserId())
  if (acctId) activeAccountUserId = acctId
  const cacheKey = makeMediaCacheKey(acctId, activeTargetKey ?? 'me', params.messageId)

  const cached = await getCachedMediaBytes(cacheKey)
  if (cached) {
    if (params.abortSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }
    params.onProgress?.(cached.byteLength, cached.byteLength)
    return cached
  }

  const client = getActiveTelegramClient()
  if (!client) throw new Error('Telegram client is not connected.')

  const msg = liveMessages.get(params.messageId)
  if (!msg || !msg.media) {
    throw new Error('Telegram message is no longer cached. Refresh the drive and try again.')
  }

  const media = msg.media
  if (
    !(media instanceof Document) &&
    !(media instanceof Video) &&
    !(media instanceof Audio) &&
    !(media instanceof Voice) &&
    !(media instanceof Photo)
  ) {
    throw new Error('Unsupported Telegram media type for download.')
  }

  const chunks: Uint8Array[] = []
  let totalLength = 0

  for await (const chunk of client.downloadAsIterable(media, {
    fileSize: media.fileSize,
    dcId: media.dcId,
    progressCallback: params.onProgress,
    abortSignal: params.abortSignal,
  })) {
    chunks.push(chunk)
    totalLength += chunk.byteLength
  }

  const output = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.byteLength
  }

  void putCachedMediaBytes(cacheKey, output)
  return output
}

export function loadItemThumbnailUrl(messageId: number): Promise<string | null> {
  const existing = thumbCache.get(messageId)
  if (existing) return Promise.resolve(existing)

  const pending = inFlightThumbs.get(messageId)
  if (pending) return pending

  const client = getActiveTelegramClient()
  const msg = liveMessages.get(messageId)
  const startTargetKey = activeTargetKey
  if (!client || !msg || !msg.media) return Promise.resolve(null)

  const media = msg.media
  let thumb: Thumbnail | null = null

  if (media instanceof Photo) {
    thumb =
      media.getThumbnail(Thumbnail.THUMB_320x320_BOX) ??
      media.getThumbnail(Thumbnail.THUMB_100x100_BOX) ??
      media.thumbnails.find((t) => !t.isVideo && Number.isFinite(t.width)) ??
      null
  } else if (media instanceof Document || media instanceof Video || media instanceof Audio) {
    thumb =
      media.getThumbnail(Thumbnail.THUMB_320x320_BOX) ??
      media.getThumbnail(Thumbnail.THUMB_100x100_BOX) ??
      media.thumbnails.find((t) => !t.isVideo && Number.isFinite(t.width)) ??
      null
  }

  if (!thumb) return Promise.resolve(null)

  const selectedThumb = thumb
  const loadPromise = (async () => {
    try {
      const bytes = await client.downloadAsBuffer(selectedThumb)
      if (
        bytes.byteLength === 0 ||
        activeTargetKey !== startTargetKey ||
        !liveMessages.has(messageId)
      ) {
        return null
      }
      const prev = thumbCache.get(messageId)
      if (prev) return prev
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }))
      thumbCache.set(messageId, url)
      return url
    } catch {
      return null
    } finally {
      inFlightThumbs.delete(messageId)
    }
  })()

  inFlightThumbs.set(messageId, loadPromise)
  return loadPromise
}

export async function duplicateMessageInTarget(
  target: StorageTarget,
  messageId: number,
  parentId: string | null,
): Promise<DriveItem | null> {
  const client = getActiveTelegramClient()
  if (!client) throw new Error('Telegram client is not connected.')

  const copied = await client.sendCopy({
    toChatId: target.peerId,
    fromChatId: target.peerId,
    message: messageId,
  })
  liveMessages.set(copied.id, copied)

  const tempManifest = emptyManifest()
  if (parentId) {
    tempManifest.overrides[String(copied.id)] = { parentId }
  }
  return messageToDriveItem(copied, target, tempManifest)
}

export async function deleteTelegramMessagesPermanently(
  target: StorageTarget,
  messageIds: number[],
): Promise<void> {
  if (messageIds.length === 0) return
  const client = getActiveTelegramClient()
  if (!client) throw new Error('Telegram client is not connected.')

  await client.deleteMessagesById(target.peerId, messageIds, { revoke: true })
  for (const id of messageIds) {
    liveMessages.delete(id)
    const thumb = thumbCache.get(id)
    if (thumb) {
      URL.revokeObjectURL(thumb)
      thumbCache.delete(id)
    }
  }
}

export async function publishShareBundleToChannel(
  target: StorageTarget,
  bundle: PublicShareBundle,
): Promise<number> {
  const client = getActiveTelegramClient()
  if (!client) throw new Error('Telegram client is not connected.')
  if (!target.canPost) throw new Error('Selected Telegram channel is read-only.')

  const cleanBundle: PublicShareBundle = {
    v: 1,
    t: bundle.t,
    c: bundle.c,
    d: bundle.d,
    f: bundle.f,
  }
  const serialized = JSON.stringify(cleanBundle)
  const textPayload = `${SHARE_POST_TAG}\n${serialized}`

  if (textPayload.length <= MAX_TEXT_MANIFEST_CHARS) {
    const sent = await client.sendText(target.peerId, textPayload)
    return sent.id
  }

  const bytes = new TextEncoder().encode(serialized)
  const file = new File([bytes], 'fylune-share.json', { type: 'application/json' })
  const sent = await client.sendMedia(target.peerId, {
    type: 'document',
    file,
    fileName: 'fylune-share.json',
    fileMime: 'application/json',
    caption: SHARE_POST_TAG,
  })
  return sent.id
}
