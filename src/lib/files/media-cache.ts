const MEDIA_CACHE_DB = 'fylune-media-cache'
const MEDIA_CACHE_VERSION = 1
const STORE_NAME = 'files'

const MAX_MEMORY_BYTES = 120 * 1024 * 1024 // 120 MB in-memory LRU
const MAX_SINGLE_IDB_BYTES = 80 * 1024 * 1024 // 80 MB max persisted item
const MAX_TOTAL_IDB_BYTES = 250 * 1024 * 1024 // 250 MB persistent cap

interface MemoryEntry {
  bytes: Uint8Array
  size: number
  accessedAt: number
}

interface IdbMediaRecord {
  key: string
  buffer: ArrayBuffer
  size: number
  accessedAt: number
}

const memoryCache = new Map<string, MemoryEntry>()
let currentMemoryBytes = 0

export function makeMediaCacheKey(
  accountUserId: number,
  targetPeerId: string,
  messageId: number,
): string {
  return `${accountUserId}:${targetPeerId}:${messageId}`
}

function evictMemoryIfNeeded(incomingSize: number): void {
  if (incomingSize > MAX_MEMORY_BYTES) return
  while (currentMemoryBytes + incomingSize > MAX_MEMORY_BYTES && memoryCache.size > 0) {
    let oldestKey: string | null = null
    let oldestTime = Infinity
    for (const [key, entry] of memoryCache.entries()) {
      if (entry.accessedAt < oldestTime) {
        oldestTime = entry.accessedAt
        oldestKey = key
      }
    }
    if (!oldestKey) break
    const victim = memoryCache.get(oldestKey)
    memoryCache.delete(oldestKey)
    if (victim) currentMemoryBytes -= victim.size
  }
}

export function peekMemoryMediaCache(key: string): Uint8Array | null {
  const entry = memoryCache.get(key)
  if (!entry) return null
  entry.accessedAt = Date.now()
  return entry.bytes
}

export function setMemoryMediaCache(key: string, bytes: Uint8Array): void {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEMORY_BYTES) return
  const existing = memoryCache.get(key)
  if (existing) {
    currentMemoryBytes -= existing.size
    memoryCache.delete(key)
  }
  evictMemoryIfNeeded(bytes.byteLength)
  memoryCache.set(key, {
    bytes,
    size: bytes.byteLength,
    accessedAt: Date.now(),
  })
  currentMemoryBytes += bytes.byteLength
}

export function clearMemoryMediaCache(): void {
  memoryCache.clear()
  currentMemoryBytes = 0
}

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(MEDIA_CACHE_DB, MEDIA_CACHE_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' })
      }
    }
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
    req.onblocked = () => reject(new Error('Media cache open blocked by another tab'))
    req.onerror = () => reject(req.error ?? new Error('Failed to open media cache DB'))
  })
}

async function trimIdbCache(db: IDBDatabase): Promise<void> {
  try {
    const entries = await new Promise<Array<{ key: string; size: number; accessedAt: number }>>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const store = tx.objectStore(STORE_NAME)
        const list: Array<{ key: string; size: number; accessedAt: number }> = []
        const cursorReq = store.openCursor()
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result
          if (cursor) {
            const val = cursor.value as IdbMediaRecord
            list.push({ key: val.key, size: val.size, accessedAt: val.accessedAt })
            cursor.continue()
          }
        }
        cursorReq.onerror = () => reject(cursorReq.error ?? new Error('Cursor read failed'))
        tx.oncomplete = () => resolve(list)
        tx.onabort = () => reject(tx.error ?? new Error('Cursor aborted'))
      },
    )

    let total = entries.reduce((sum, e) => sum + e.size, 0)
    if (total <= MAX_TOTAL_IDB_BYTES) return

    entries.sort((a, b) => a.accessedAt - b.accessedAt)
    const keysToDelete: string[] = []
    for (const item of entries) {
      if (total <= MAX_TOTAL_IDB_BYTES) break
      keysToDelete.push(item.key)
      total -= item.size
    }

    if (keysToDelete.length > 0) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        const store = tx.objectStore(STORE_NAME)
        for (const k of keysToDelete) {
          store.delete(k)
        }
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
      })
    }
  } catch {
    // Best-effort cache trim
  }
}

export async function getCachedMediaBytes(key: string): Promise<Uint8Array | null> {
  const inRam = peekMemoryMediaCache(key)
  if (inRam) return inRam

  let db: IDBDatabase | null = null
  try {
    db = await openCacheDb()
    const record = await new Promise<IdbMediaRecord | undefined>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(key)
      req.onsuccess = () => resolve(req.result as IdbMediaRecord | undefined)
      req.onerror = () => reject(req.error ?? new Error('Cache lookup failed'))
    })

    if (!record?.buffer) return null

    const bytes = new Uint8Array(record.buffer)
    setMemoryMediaCache(key, bytes)

    // Update access timestamp and await commit before closing db
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put({ ...record, accessedAt: Date.now() })
      tx.oncomplete = () => resolve()
      tx.onabort = () => resolve()
      tx.onerror = () => resolve()
    })

    return bytes
  } catch {
    return null
  } finally {
    db?.close()
  }
}

export async function putCachedMediaBytes(key: string, bytes: Uint8Array): Promise<void> {
  if (bytes.byteLength === 0) return
  setMemoryMediaCache(key, bytes)

  if (bytes.byteLength > MAX_SINGLE_IDB_BYTES) return

  let db: IDBDatabase | null = null
  try {
    db = await openCacheDb()
    const bufferCopy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite')
      const record: IdbMediaRecord = {
        key,
        buffer: bufferCopy as ArrayBuffer,
        size: bytes.byteLength,
        accessedAt: Date.now(),
      }
      tx.objectStore(STORE_NAME).put(record)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('Media cache transaction aborted'))
      tx.onerror = () => reject(tx.error ?? new Error('Failed to store cached media'))
    })
    await trimIdbCache(db)
  } catch {
    // Ignore IndexedDB quota / private-mode storage errors gracefully
  } finally {
    db?.close()
  }
}

export async function clearAllPersistentMediaCache(): Promise<void> {
  clearMemoryMediaCache()
  await new Promise<void>((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve()
        return
      }
      const req = indexedDB.deleteDatabase(MEDIA_CACHE_DB)
      req.onsuccess = () => resolve()
      req.onerror = () => resolve()
      req.onblocked = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function getMediaCacheStats(): Promise<{ count: number; totalBytes: number }> {
  let db: IDBDatabase | null = null
  try {
    db = await openCacheDb()
    return await new Promise<{ count: number; totalBytes: number }>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly')
      let count = 0
      let totalBytes = 0
      const cursorReq = tx.objectStore(STORE_NAME).openCursor()
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result
        if (cursor) {
          const val = cursor.value as IdbMediaRecord
          count += 1
          totalBytes += val.size || 0
          cursor.continue()
        }
      }
      cursorReq.onerror = () => reject(cursorReq.error ?? new Error('Cursor failed'))
      tx.oncomplete = () => resolve({ count, totalBytes })
      tx.onabort = () => reject(tx.error ?? new Error('Cursor aborted'))
    })
  } catch {
    return {
      count: memoryCache.size,
      totalBytes: currentMemoryBytes,
    }
  } finally {
    db?.close()
  }
}
