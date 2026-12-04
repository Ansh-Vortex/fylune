import { gunzipSync, unzipSync, zipSync, type Zippable } from 'fflate'

export interface ArchiveEntry {
  path: string
  name: string
  parentPath: string
  isDirectory: boolean
  sizeBytes: number
  compressedBytes?: number
  crc?: number
}

export interface ParsedArchive {
  format: 'zip' | 'gz'
  entries: ArchiveEntry[]
  extractEntry: (path: string) => Uint8Array
}

function normalizePath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '')
}

function splitPath(cleanPath: string): { name: string; parentPath: string } {
  const idx = cleanPath.lastIndexOf('/')
  if (idx === -1) return { name: cleanPath, parentPath: '' }
  return {
    name: cleanPath.slice(idx + 1),
    parentPath: cleanPath.slice(0, idx),
  }
}

export function inspectArchiveBytes(bytes: Uint8Array, fileName: string): ParsedArchive {
  const lower = fileName.toLowerCase()

  if (lower.endsWith('.gz') && !lower.endsWith('.tar.gz')) {
    const decompressed = gunzipSync(bytes)
    const innerName = fileName.replace(/\.gz$/i, '') || 'extracted-file'
    return {
      format: 'gz',
      entries: [
        {
          path: innerName,
          name: innerName,
          parentPath: '',
          isDirectory: false,
          sizeBytes: decompressed.byteLength,
          compressedBytes: bytes.byteLength,
        },
      ],
      extractEntry: () => decompressed,
    }
  }

  // Parse ZIP entries with fflate
  const unzipped = unzipSync(bytes)
  const dirSet = new Set<string>()
  const entries: ArchiveEntry[] = []

  for (const [rawPath, data] of Object.entries(unzipped)) {
    const isExplicitDir = rawPath.endsWith('/')
    const clean = normalizePath(rawPath)
    if (!clean) continue

    // Ensure intermediate parent directories exist in tree
    const parts = clean.split('/')
    for (let i = 1; i < parts.length; i++) {
      const dirPath = parts.slice(0, i).join('/')
      if (!dirSet.has(dirPath)) {
        dirSet.add(dirPath)
        const split = splitPath(dirPath)
        entries.push({
          path: dirPath,
          name: split.name,
          parentPath: split.parentPath,
          isDirectory: true,
          sizeBytes: 0,
        })
      }
    }

    if (isExplicitDir) {
      if (!dirSet.has(clean)) {
        dirSet.add(clean)
        const split = splitPath(clean)
        entries.push({
          path: clean,
          name: split.name,
          parentPath: split.parentPath,
          isDirectory: true,
          sizeBytes: 0,
        })
      }
    } else {
      const split = splitPath(clean)
      entries.push({
        path: clean,
        name: split.name,
        parentPath: split.parentPath,
        isDirectory: false,
        sizeBytes: data.byteLength,
      })
    }
  }

  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  })

  return {
    format: 'zip',
    entries,
    extractEntry: (targetPath: string) => {
      const cleanTarget = normalizePath(targetPath)
      for (const [rawPath, data] of Object.entries(unzipped)) {
        if (normalizePath(rawPath) === cleanTarget && !rawPath.endsWith('/')) {
          return data
        }
      }
      throw new Error(`Archive entry not found: ${targetPath}`)
    },
  }
}

function makeUniqueArchivePath(cleanPath: string, usedPaths: Set<string>): string {
  if (!usedPaths.has(cleanPath)) {
    usedPaths.add(cleanPath)
    return cleanPath
  }
  const slashIdx = cleanPath.lastIndexOf('/')
  const dir = slashIdx >= 0 ? cleanPath.slice(0, slashIdx + 1) : ''
  const baseName = slashIdx >= 0 ? cleanPath.slice(slashIdx + 1) : cleanPath
  const dotIdx = baseName.lastIndexOf('.')
  const stem = dotIdx > 0 ? baseName.slice(0, dotIdx) : baseName
  const ext = dotIdx > 0 ? baseName.slice(dotIdx) : ''

  let counter = 2
  while (true) {
    const candidate = `${dir}${stem} (${counter})${ext}`
    if (!usedPaths.has(candidate)) {
      usedPaths.add(candidate)
      return candidate
    }
    counter += 1
  }
}

export function createZipArchive(
  files: Array<{ path: string; data: Uint8Array }>,
  level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = 6,
): Uint8Array {
  const tree: Zippable = {}
  const usedPaths = new Set<string>()
  for (const file of files) {
    const clean = normalizePath(file.path)
    if (!clean) continue
    const uniquePath = makeUniqueArchivePath(clean, usedPaths)
    tree[uniquePath] = [file.data, { level }]
  }
  return zipSync(tree)
}

export function guessMimeFromName(fileName: string): string {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.gif')) return 'image/gif'
  if (lower.endsWith('.svg')) return 'image/svg+xml'
  if (lower.endsWith('.pdf')) return 'application/pdf'
  if (lower.endsWith('.mp4')) return 'video/mp4'
  if (lower.endsWith('.webm')) return 'video/webm'
  if (lower.endsWith('.mp3')) return 'audio/mpeg'
  if (lower.endsWith('.wav')) return 'audio/wav'
  if (lower.endsWith('.json')) return 'application/json'
  if (lower.endsWith('.md')) return 'text/markdown'
  if (lower.endsWith('.txt') || lower.endsWith('.log')) return 'text/plain'
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'text/typescript'
  if (lower.endsWith('.js') || lower.endsWith('.jsx')) return 'text/javascript'
  if (lower.endsWith('.css')) return 'text/css'
  if (lower.endsWith('.html')) return 'text/html'
  if (lower.endsWith('.zip')) return 'application/zip'
  return 'application/octet-stream'
}
