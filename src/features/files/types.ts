export type NavSection = 'files' | 'recent' | 'starred' | 'shared' | 'trash' | 'settings'

export type FileCategory =
  | 'folder'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'image'
  | 'video'
  | 'audio'
  | 'archive'
  | 'code'
  | 'other'

export type ViewMode = 'list' | 'grid'

export type SortField = 'name' | 'type' | 'size' | 'modifiedAt'
export type SortDirection = 'asc' | 'desc'

export interface DriveItem {
  id: string
  parentId: string | null
  name: string
  category: FileCategory
  extension: string | null
  mimeType: string
  sizeBytes: number
  modifiedAt: string
  createdAt: string
  starred: boolean
  shared: boolean
  trashed: boolean
  /** Real Telegram message ID inside the active storage target (undefined for virtual folders) */
  messageId?: number
  /** Telegram media dimensions or duration when available */
  width?: number
  height?: number
  duration?: number
  /** Cached thumbnail ObjectURL for image/video cards */
  thumbUrl?: string | null
  /** Permalink for channel/group messages when available */
  telegramLink?: string | null
  /** Computed count of direct non-trashed children for folders */
  itemCount?: number
  description?: string
}

export function formatCategoryLabel(category: FileCategory, extension: string | null): string {
  if (category === 'folder') return 'Folder'
  if (extension) return extension.toUpperCase()
  return category.charAt(0).toUpperCase() + category.slice(1)
}

export function extractExtension(fileName: string): string | null {
  const clean = fileName.trim()
  const lower = clean.toLowerCase()
  if (lower.endsWith('.tar.gz')) return 'tar.gz'
  if (lower.endsWith('.tar.bz2')) return 'tar.bz2'
  if (lower.endsWith('.tar.xz')) return 'tar.xz'
  const dot = clean.lastIndexOf('.')
  if (dot <= 0 || dot === clean.length - 1) return null
  return clean.slice(dot + 1).toLowerCase()
}

const ARCHIVE_EXTS = new Set(['zip', 'gz', 'tgz', 'tar', 'tar.gz', 'rar', '7z', 'bz2', 'xz'])
const CODE_EXTS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'json',
  'py',
  'rs',
  'go',
  'java',
  'kt',
  'c',
  'cpp',
  'h',
  'hpp',
  'cs',
  'css',
  'scss',
  'html',
  'xml',
  'yaml',
  'yml',
  'toml',
  'sh',
  'bash',
  'ps1',
  'sql',
  'env',
])
const TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'log', 'csv', 'tsv', 'ini', 'conf', 'cfg'])
const DOC_EXTS = new Set(['pdf', 'doc', 'docx', 'rtf', 'odt', 'epub', ...TEXT_EXTS])
const SHEET_EXTS = new Set(['xls', 'xlsx', 'ods', 'numbers'])
const SLIDE_EXTS = new Set(['ppt', 'pptx', 'key', 'odp'])
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif', 'ico', 'heic'])
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv'])
const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'oga', 'opus', 'flac', 'm4a', 'aac', 'wma'])

export function inferFileCategory(fileName: string, mimeType: string): FileCategory {
  const ext = extractExtension(fileName)
  const mime = mimeType.toLowerCase()

  if (ext && ARCHIVE_EXTS.has(ext)) return 'archive'
  if (mime.includes('zip') || mime.includes('gzip') || mime.includes('tar') || mime.includes('7z') || mime.includes('rar')) {
    return 'archive'
  }

  if (ext && CODE_EXTS.has(ext)) return 'code'
  if (mime.includes('typescript') || mime.includes('javascript') || mime === 'application/json') {
    return 'code'
  }

  if (ext && SHEET_EXTS.has(ext)) return 'spreadsheet'
  if (mime.includes('spreadsheet') || mime.includes('excel')) return 'spreadsheet'

  if (ext && SLIDE_EXTS.has(ext)) return 'presentation'
  if (mime.includes('presentation') || mime.includes('powerpoint') || mime.includes('keynote')) {
    return 'presentation'
  }

  if (mime.startsWith('image/') || (ext && IMAGE_EXTS.has(ext))) return 'image'
  if (mime.startsWith('video/') || (ext && VIDEO_EXTS.has(ext))) return 'video'
  if (mime.startsWith('audio/') || (ext && AUDIO_EXTS.has(ext))) return 'audio'
  if (mime === 'application/pdf' || mime.startsWith('text/') || (ext && DOC_EXTS.has(ext))) {
    return 'document'
  }

  return 'other'
}

export function isEditableTextItem(item: Pick<DriveItem, 'extension' | 'mimeType' | 'sizeBytes'>): boolean {
  if (item.sizeBytes > 5 * 1024 * 1024) return false
  const ext = item.extension?.toLowerCase()
  const mime = item.mimeType.toLowerCase()
  if (ext && (CODE_EXTS.has(ext) || TEXT_EXTS.has(ext))) return true
  return mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml'
}

export function isSupportedArchiveItem(item: Pick<DriveItem, 'extension' | 'mimeType'>): boolean {
  const ext = item.extension?.toLowerCase()
  const mime = item.mimeType.toLowerCase()
  return ext === 'zip' || ext === 'gz' || mime === 'application/zip' || mime === 'application/x-zip-compressed'
}
