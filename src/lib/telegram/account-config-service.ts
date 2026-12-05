import { type Message } from '@mtcute/web'
import type { StorageTarget } from '@/lib/storage/idb-vault'
import { getActiveTelegramClient } from './client-manager'

const ACCOUNT_TAG = '#fylune_account_v1'

export interface TelegramAccountConfig {
  v: 1
  storageTarget: StorageTarget | null
  hostingRelayUrl: string
  botToken?: string
  botUsername?: string
  updatedAt: number
}

let activeAccountMsgId: number | null = null
let accountSaveQueue: Promise<void> = Promise.resolve()

export function clearAccountConfigCache(): void {
  activeAccountMsgId = null
}

function parseAccountConfig(raw: string): TelegramAccountConfig | null {
  if (!raw.startsWith(ACCOUNT_TAG)) return null
  try {
    const jsonPart = raw.slice(ACCOUNT_TAG.length).trim()
    const parsed = JSON.parse(jsonPart) as Partial<TelegramAccountConfig>
    if (parsed && parsed.v === 1) {
      return {
        v: 1,
        storageTarget: parsed.storageTarget ?? null,
        hostingRelayUrl: typeof parsed.hostingRelayUrl === 'string' ? parsed.hostingRelayUrl : '',
        botToken: typeof parsed.botToken === 'string' ? parsed.botToken : '',
        botUsername: typeof parsed.botUsername === 'string' ? parsed.botUsername : '',
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      }
    }
    return null
  } catch {
    return null
  }
}

async function resolveTargetAccessOnNewDevice(target: StorageTarget | null): Promise<StorageTarget | null> {
  if (!target) return null
  if (target.peerId === 'me') return target

  const client = getActiveTelegramClient()
  if (!client) return target

  try {
    const chat = await client.getChat(target.peerId)
    return {
      ...target,
      title: chat.displayName || chat.title || target.title,
      username: chat.username ?? target.username,
    }
  } catch {
    // On a fresh device/browser, warm dialog peers so mtcute caches access_hash values
    try {
      for await (const dialog of client.iterDialogs({ limit: 100 })) {
        if (dialog.peer.id === target.peerId) {
          return {
            ...target,
            title: dialog.peer.displayName || target.title,
            username: dialog.peer.username ?? target.username,
          }
        }
      }
    } catch {
      // Ignore if dialog fetch fails; caller can still prompt target picker if inaccessible
    }
    return target
  }
}

export async function loadAccountConfigFromTelegram(): Promise<TelegramAccountConfig | null> {
  const client = getActiveTelegramClient()
  if (!client) return null

  let matchedMsg: Message | null = null
  let matchedConfig: TelegramAccountConfig | null = null

  try {
    const searched = await client.searchMessages({
      chatId: 'me',
      query: ACCOUNT_TAG,
      limit: 5,
    })
    for (const msg of searched) {
      const parsed = parseAccountConfig(msg.text)
      if (parsed && (!matchedConfig || parsed.updatedAt >= matchedConfig.updatedAt)) {
        matchedConfig = parsed
        matchedMsg = msg
      }
    }
  } catch {
    // Fallback to scanning recent Saved Messages
  }

  if (!matchedConfig) {
    try {
      for await (const msg of client.iterHistory('me', { limit: 40 })) {
        const parsed = parseAccountConfig(msg.text)
        if (parsed) {
          matchedConfig = parsed
          matchedMsg = msg
          break
        }
      }
    } catch {
      return null
    }
  }

  if (!matchedConfig) return null
  activeAccountMsgId = matchedMsg?.id ?? null

  const resolvedTarget = await resolveTargetAccessOnNewDevice(matchedConfig.storageTarget)
  return {
    ...matchedConfig,
    storageTarget: resolvedTarget,
  }
}

export function saveAccountConfigToTelegram(config: {
  storageTarget: StorageTarget | null
  hostingRelayUrl: string
  botToken?: string
  botUsername?: string
}): Promise<void> {
  const run = accountSaveQueue.then(async () => {
    const client = getActiveTelegramClient()
    if (!client) return

    const payload: TelegramAccountConfig = {
      v: 1,
      storageTarget: config.storageTarget,
      hostingRelayUrl: config.hostingRelayUrl,
      ...(config.botToken ? { botToken: config.botToken } : {}),
      ...(config.botUsername ? { botUsername: config.botUsername } : {}),
      updatedAt: Date.now(),
    }

    const textPayload = `${ACCOUNT_TAG}\n${JSON.stringify(payload)}`

    try {
      if (!activeAccountMsgId) {
        const existing = await client
          .searchMessages({ chatId: 'me', query: ACCOUNT_TAG, limit: 5 })
          .catch(() => [])
        let latestMsg: Message | null = null
        let latestTs = -1
        for (const msg of existing) {
          const parsed = parseAccountConfig(msg.text)
          if (parsed && parsed.updatedAt >= latestTs) {
            latestTs = parsed.updatedAt
            latestMsg = msg
          }
        }
        if (latestMsg) activeAccountMsgId = latestMsg.id
      }

      if (activeAccountMsgId) {
        try {
          await client.editMessage({
            chatId: 'me',
            message: activeAccountMsgId,
            text: textPayload,
          })
          return
        } catch {
          // Message was deleted or uneditable; create a fresh one below
        }
      }

      const sent = await client.sendText('me', textPayload)
      activeAccountMsgId = sent.id
    } catch {
      // Non-fatal: IndexedDB copy remains available locally
    }
  })

  accountSaveQueue = run.catch(() => undefined)
  return run
}
