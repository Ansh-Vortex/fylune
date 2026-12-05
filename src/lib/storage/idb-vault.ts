import type { AiGatewaySettings } from '@/lib/ai/ai-gateway'
import type { PasscodeRecord } from '@/lib/crypto/passcode'

const VAULT_DB_NAME = 'fylune-vault'
const VAULT_DB_VERSION = 1
const KV_STORE = 'kv'

export const MTPROTO_SESSION_DB = 'fylune-mtproto-session'

export interface ApiCredentials {
  apiId: number
  apiHash: string
  testMode: boolean
  updatedAt: number
}

export interface SessionMeta {
  connectedAt: number
  lastVerifiedAt: number
  authMethod: 'qr' | 'phone'
}

export interface LockStateRecord {
  locked: boolean
  lockedAt: number | null
  autoLockMinutes: number
}

export type StorageTargetKind = 'saved' | 'channel' | 'supergroup' | 'group' | 'chat'

export interface StorageTarget {
  peerId: number | 'me'
  title: string
  kind: StorageTargetKind
  username: string | null
  canPost: boolean
  canDeleteMessages: boolean
  selectedAt: number
}

export type ThemePreference = 'light' | 'dark' | 'system'

export interface DriveManifestFolder {
  id: string
  parentId: string | null
  name: string
  createdAt: string
  modifiedAt: string
  starred?: boolean
  trashed?: boolean
}

export interface DriveItemOverride {
  parentId?: string | null
  name?: string
  starred?: boolean
  trashed?: boolean
  description?: string
}

export interface DriveManifest {
  v: 1
  folders: DriveManifestFolder[]
  overrides: Record<string, DriveItemOverride>
  updatedAt: number
}

export interface ScopedDriveManifestRecord {
  accountUserId: number
  targetPeerId: string
  manifest: DriveManifest
}

interface VaultSchema {
  apiCredentials: ApiCredentials
  sessionMeta: SessionMeta
  passcode: PasscodeRecord
  lockState: LockStateRecord
  theme: ThemePreference
  storageTarget: StorageTarget
  localDriveManifest: ScopedDriveManifestRecord
  hostingRelayUrl: string
  botToken: string
  botUsername: string
  aiSettings: AiGatewaySettings
}

type VaultKey = keyof VaultSchema

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(KV_STORE)) {
        db.createObjectStore(KV_STORE)
      }
    }
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
    req.onblocked = () => reject(new Error('IndexedDB open blocked by another tab'))
    req.onerror = () => reject(req.error ?? new Error('Failed to open local IndexedDB vault'))
  })
}

async function withStore<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openVaultDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(KV_STORE, mode)
      const store = tx.objectStore(KV_STORE)
      const request = fn(store)
      let reqResult: T
      let hasResult = false
      request.onsuccess = () => {
        reqResult = request.result
        hasResult = true
      }
      request.onerror = () => reject(request.error ?? new Error('IndexedDB operation failed'))
      tx.oncomplete = () => {
        if (hasResult) {
          resolve(reqResult)
        } else {
          resolve(undefined as T)
        }
      }
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    })
  } finally {
    db.close()
  }
}

export const idbVault = {
  async get<K extends VaultKey>(key: K): Promise<VaultSchema[K] | null> {
    const value = await withStore<VaultSchema[K] | undefined>(
      'readonly',
      (store) => store.get(key) as IDBRequest<VaultSchema[K] | undefined>,
    )
    return value ?? null
  },

  async set<K extends VaultKey>(key: K, value: VaultSchema[K]): Promise<void> {
    await withStore('readwrite', (store) => store.put(value, key))
  },

  async remove(key: VaultKey): Promise<void> {
    await withStore('readwrite', (store) => store.delete(key))
  },

  async clearSessionScopedData(): Promise<void> {
    await Promise.all([
      idbVault.remove('sessionMeta'),
      idbVault.remove('lockState'),
      idbVault.remove('passcode'),
      idbVault.remove('storageTarget'),
      idbVault.remove('localDriveManifest'),
      idbVault.remove('hostingRelayUrl'),
      idbVault.remove('botToken'),
      idbVault.remove('botUsername'),
      idbVault.remove('aiSettings'),
    ])
  },

  async clearAll(): Promise<void> {
    const db = await openVaultDb()
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(KV_STORE, 'readwrite')
        tx.objectStore(KV_STORE).clear()
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error ?? new Error('Failed to clear vault'))
        tx.onerror = () => reject(tx.error ?? new Error('Failed to clear vault'))
      })
    } finally {
      db.close()
    }
  },
}

export function deleteIndexedDbDatabase(dbName: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(dbName)
      req.onsuccess = () => resolve()
      req.onerror = () => resolve()
      req.onblocked = () => resolve()
    } catch {
      resolve()
    }
  })
}
