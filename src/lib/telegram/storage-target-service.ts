import { Chat, User } from '@mtcute/web'
import type { StorageTarget, StorageTargetKind } from '@/lib/storage/idb-vault'
import { getActiveTelegramClient } from './client-manager'

export interface AvailableStorageDialog {
  peerId: number | 'me'
  title: string
  kind: StorageTargetKind
  username: string | null
  canPost: boolean
  canDeleteMessages: boolean
  subtitle: string
}

export const SAVED_MESSAGES_DIALOG: AvailableStorageDialog = {
  peerId: 'me',
  title: 'Saved Messages',
  kind: 'saved',
  username: null,
  canPost: true,
  canDeleteMessages: true,
  subtitle: 'Private personal cloud · Only visible to you',
}

let cachedDialogs: AvailableStorageDialog[] | null = null
let inFlightDialogsPromise: Promise<AvailableStorageDialog[]> | null = null

export function clearStorageTargetCache(): void {
  cachedDialogs = null
  inFlightDialogsPromise = null
}

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(timeoutMessage)), ms)
    promise.then(
      (val) => {
        window.clearTimeout(timer)
        resolve(val)
      },
      (err) => {
        window.clearTimeout(timer)
        reject(err instanceof Error ? err : new Error(String(err)))
      },
    )
  })
}

export async function listAvailableStorageTargets(options?: {
  forceRefresh?: boolean
  onProgress?: (dialogs: AvailableStorageDialog[]) => void
}): Promise<AvailableStorageDialog[]> {
  const client = getActiveTelegramClient()
  if (!client) throw new Error('Telegram client is not connected.')

  if (!options?.forceRefresh && cachedDialogs) {
    options?.onProgress?.(cachedDialogs)
    return cachedDialogs
  }

  if (!options?.forceRefresh && inFlightDialogsPromise) {
    return inFlightDialogsPromise
  }

  const runFetch = async (): Promise<AvailableStorageDialog[]> => {
    const results: AvailableStorageDialog[] = [SAVED_MESSAGES_DIALOG]
    const seenIds = new Set<number | 'me'>(['me'])
    let finishedOrTimedOut = false

    const collectTask = (async () => {
      for await (const dialog of client.iterDialogs({
        limit: 50,
        chunkSize: 50,
        archived: 'keep',
      })) {
        if (finishedOrTimedOut) break
        const peer = dialog.peer
        if (seenIds.has(peer.id)) continue

        if (peer instanceof User) {
          if (peer.isSelf || peer.isDeleted) continue
          seenIds.add(peer.id)
          results.push({
            peerId: peer.id,
            title: peer.displayName || peer.firstName || `User ${peer.id}`,
            kind: 'chat',
            username: peer.username,
            canPost: true,
            canDeleteMessages: true,
            subtitle: peer.username ? `@${peer.username} · Direct chat` : 'Direct chat',
          })
        } else if (peer instanceof Chat) {
          if (peer.isLikelyUnavailable || peer.isBanned) continue
          seenIds.add(peer.id)

          const isChannel = peer.chatType === 'channel'
          const kind: StorageTargetKind =
            peer.chatType === 'channel'
              ? 'channel'
              : peer.chatType === 'supergroup'
                ? 'supergroup'
                : 'group'

          const canPost =
            !isChannel || peer.isCreator || peer.isAdmin || Boolean(peer.adminRights?.postMessages)
          const canDelete = peer.isCreator || peer.isAdmin || !isChannel

          const typeLabel =
            kind === 'channel'
              ? peer.isCreator
                ? 'Your Channel'
                : 'Channel'
              : kind === 'supergroup'
                ? 'Supergroup'
                : 'Group'

          results.push({
            peerId: peer.id,
            title: peer.displayName || peer.title || `Chat ${peer.id}`,
            kind,
            username: peer.username,
            canPost,
            canDeleteMessages: canDelete,
            subtitle: canPost
              ? `${typeLabel}${peer.username ? ` · @${peer.username}` : ''}`
              : `${typeLabel} · Read-only (no post permission)`,
          })
        }

        if (!finishedOrTimedOut && (results.length <= 20 || results.length % 10 === 0)) {
          options?.onProgress?.([...results])
        }
      }
      return [...results]
    })()

    try {
      const completed = await withTimeout(
        collectTask,
        10000,
        'Loading chats timed out — showing Saved Messages and any chats loaded so far.',
      )
      finishedOrTimedOut = true
      cachedDialogs = completed
      return completed
    } catch (err) {
      finishedOrTimedOut = true
      if (results.length > 1) {
        const snapshot = [...results]
        cachedDialogs = snapshot
        return snapshot
      }
      throw err
    }
  }

  const promise = runFetch().finally(() => {
    if (inFlightDialogsPromise === promise) {
      inFlightDialogsPromise = null
    }
  })

  inFlightDialogsPromise = promise
  return promise
}

export async function createPrivateStorageChannel(
  title: string,
  description?: string,
): Promise<StorageTarget> {
  const client = getActiveTelegramClient()
  if (!client) throw new Error('Telegram client is not connected.')

  const cleanTitle = title.trim() || 'Fylune Cloud Drive'
  const chat = await withTimeout(
    client.createChannel({
      title: cleanTitle,
      description:
        description?.trim() ||
        'Personal cloud storage vault managed by Fylune (open-source Telegram MTProto client).',
    }),
    12000,
    'Creating Telegram channel timed out. Check your connection and try again.',
  )

  cachedDialogs = null

  return {
    peerId: chat.id,
    title: chat.displayName || cleanTitle,
    kind: 'channel',
    username: chat.username,
    canPost: true,
    canDeleteMessages: true,
    selectedAt: Date.now(),
  }
}

export function toStorageTarget(dialog: AvailableStorageDialog): StorageTarget {
  return {
    peerId: dialog.peerId,
    title: dialog.title,
    kind: dialog.kind,
    username: dialog.username,
    canPost: dialog.canPost,
    canDeleteMessages: dialog.canDeleteMessages,
    selectedAt: Date.now(),
  }
}
