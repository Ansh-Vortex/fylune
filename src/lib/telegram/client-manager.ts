import { TelegramClient, type ConnectionState } from '@mtcute/web'
import {
  deleteIndexedDbDatabase,
  MTPROTO_SESSION_DB,
  type ApiCredentials,
} from '@/lib/storage/idb-vault'

interface ManagedClientEntry {
  client: TelegramClient
  configKey: string
  connectionListeners: Set<(state: ConnectionState) => void>
  errorListeners: Set<(error: Error) => void>
  currentState: ConnectionState
  isDestroyed: boolean
}

let activeEntry: ManagedClientEntry | null = null
let pendingClientCreate: Promise<TelegramClient> | null = null

function makeConfigKey(creds: ApiCredentials): string {
  return `${creds.apiId}:${creds.testMode ? 'test' : 'prod'}:${creds.apiHash}`
}

export function getEnvDefaultCredentials(): {
  apiId: number | null
  apiHash: string
  testMode: boolean
  hasEnvDefaults: boolean
} {
  const rawId = import.meta.env.VITE_TELEGRAM_API_ID?.trim() ?? ''
  const rawHash = import.meta.env.VITE_TELEGRAM_API_HASH?.trim() ?? ''
  const parsedId = Number.parseInt(rawId, 10)
  const validId = Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null
  const validHash = /^[a-f0-9]{32}$/i.test(rawHash) ? rawHash : ''
  const testMode = import.meta.env.VITE_TELEGRAM_TEST_MODE === 'true'

  return {
    apiId: validId,
    apiHash: validHash,
    testMode,
    hasEnvDefaults: validId !== null && validHash.length === 32,
  }
}

export async function getOrCreateTelegramClient(
  creds: ApiCredentials,
): Promise<TelegramClient> {
  if (pendingClientCreate) {
    await pendingClientCreate.catch(() => undefined)
  }

  const configKey = makeConfigKey(creds)

  if (
    activeEntry &&
    activeEntry.configKey === configKey &&
    !activeEntry.isDestroyed &&
    !activeEntry.client.stopSignal.aborted
  ) {
    return activeEntry.client
  }

  const createTask = (async () => {
    if (activeEntry) {
      await destroyTelegramClient()
    }

    const client = new TelegramClient({
      apiId: creds.apiId,
      apiHash: creds.apiHash,
      storage: MTPROTO_SESSION_DB,
      testMode: creds.testMode,
      // Disable mtcute console logging so sensitive MTProto/auth details never leak to browser console
      logLevel: 0,
    })

    const entry: ManagedClientEntry = {
      client,
      configKey,
      connectionListeners: new Set(),
      errorListeners: new Set(),
      currentState: 'offline',
      isDestroyed: false,
    }

    client.onConnectionState.add((state) => {
      entry.currentState = state
      for (const listener of entry.connectionListeners) {
        listener(state)
      }
    })

    client.onError.add((error) => {
      for (const listener of entry.errorListeners) {
        listener(error)
      }
    })

    activeEntry = entry
    return client
  })()

  pendingClientCreate = createTask
  try {
    return await createTask
  } finally {
    if (pendingClientCreate === createTask) {
      pendingClientCreate = null
    }
  }
}

export function getActiveTelegramClient(): TelegramClient | null {
  if (!activeEntry || activeEntry.isDestroyed || activeEntry.client.stopSignal.aborted) {
    return null
  }
  return activeEntry.client
}

export function subscribeConnectionState(
  listener: (state: ConnectionState) => void,
): () => void {
  if (!activeEntry) return () => {}
  activeEntry.connectionListeners.add(listener)
  listener(activeEntry.currentState)
  return () => {
    activeEntry?.connectionListeners.delete(listener)
  }
}

export async function destroyTelegramClient(): Promise<void> {
  if (!activeEntry) return
  const entry = activeEntry
  entry.isDestroyed = true
  entry.connectionListeners.clear()
  entry.errorListeners.clear()
  activeEntry = null

  try {
    if (!entry.client.stopSignal.aborted) {
      await entry.client.destroy()
    }
  } catch {
    // Ignore teardown errors
  }
}

export async function wipeTelegramSessionStorage(): Promise<void> {
  const client = getActiveTelegramClient()
  if (client) {
    try {
      await client.storage.clear(true)
    } catch {
      // Ignore storage clear errors before DB deletion
    }
  }
  await destroyTelegramClient()
  await deleteIndexedDbDatabase(MTPROTO_SESSION_DB)
}
