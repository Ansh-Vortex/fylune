import * as React from 'react'
import {
  Archive,
  ChevronRight,
  Download,
  Eye,
  FolderUp,
  Loader2,
  Search,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { inferFileCategory } from '@/features/files/types'
import { FileIcon } from '@/features/files/FileIcon'
import {
  guessMimeFromName,
  inspectArchiveBytes,
  type ArchiveEntry,
} from '@/lib/files/archive-utils'
import { formatBytes } from '@/lib/utils'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

interface ArchiveExplorerProps {
  bytes: Uint8Array
  fileName: string
  parentId: string | null
  readOnly?: boolean
}

export function ArchiveExplorer({
  bytes,
  fileName,
  parentId,
  readOnly = false,
}: ArchiveExplorerProps) {
  const createFolder = useWorkspaceStore((s) => s.createFolder)
  const uploadRawBytes = useWorkspaceStore((s) => s.uploadRawBytes)

  const [currentPath, setCurrentPath] = React.useState('')
  const [search, setSearch] = React.useState('')
  const [extracting, setExtracting] = React.useState(false)
  const [previewEntry, setPreviewEntry] = React.useState<{
    entry: ArchiveEntry
    text?: string
    imageUrl?: string
  } | null>(null)

  const parsedResult = React.useMemo(() => {
    try {
      return { parsed: inspectArchiveBytes(bytes, fileName), error: null }
    } catch (err) {
      return {
        parsed: null,
        error: err instanceof Error ? err.message : 'Unable to read this archive format.',
      }
    }
  }, [bytes, fileName])

  React.useEffect(() => {
    return () => {
      if (previewEntry?.imageUrl) URL.revokeObjectURL(previewEntry.imageUrl)
    }
  }, [previewEntry])

  if (parsedResult.error || !parsedResult.parsed) {
    return (
      <div className="rounded-lg border border-border bg-surface-subtle p-8 text-center">
        <Archive className="mx-auto h-8 w-8 text-muted-foreground" />
        <p className="mt-3 text-[14px] font-medium text-foreground">
          Cannot inspect archive inline
        </p>
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          {parsedResult.error ?? 'Supported inline formats: .zip and .gz.'}
        </p>
      </div>
    )
  }

  const parsed = parsedResult.parsed
  const fileEntries = parsed.entries.filter((e) => !e.isDirectory)
  const totalUncompressed = fileEntries.reduce((acc, e) => acc + e.sizeBytes, 0)

  const visibleEntries = parsed.entries.filter((entry) => {
    if (search.trim()) {
      return entry.path.toLowerCase().includes(search.trim().toLowerCase())
    }
    return entry.parentPath === currentPath
  })

  const breadcrumbs = currentPath ? currentPath.split('/') : []

  const handleDownloadEntry = (entry: ArchiveEntry) => {
    try {
      const data = parsed.extractEntry(entry.path)
      const mime = guessMimeFromName(entry.name)
      const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: mime }))
      const a = document.createElement('a')
      a.href = url
      a.download = entry.name
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
      toast.success(`Extracted "${entry.name}"`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Unable to extract "${entry.name}"`)
    }
  }

  const handleUploadEntryToDrive = async (entry: ArchiveEntry) => {
    setExtracting(true)
    try {
      const data = parsed.extractEntry(entry.path)
      await uploadRawBytes(data, entry.name, guessMimeFromName(entry.name), parentId)
      toast.success(`Extracted "${entry.name}" to Telegram drive`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Unable to upload "${entry.name}"`)
    } finally {
      setExtracting(false)
    }
  }

  const handleExtractAllToDrive = async () => {
    if (fileEntries.length === 0) return
    setExtracting(true)
    try {
      const folderName = fileName.replace(/\.(zip|gz)$/i, '') || 'Extracted Archive'
      const rootFolderId = await createFolder(folderName, parentId)
      const folderMap = new Map<string, string>([['', rootFolderId]])

      const ensureDir = async (dirPath: string): Promise<string> => {
        const cached = folderMap.get(dirPath)
        if (cached) return cached
        const segments = dirPath.split('/').filter(Boolean)
        let acc = ''
        let parent = rootFolderId
        for (const seg of segments) {
          acc = acc ? `${acc}/${seg}` : seg
          const existing = folderMap.get(acc)
          if (existing) {
            parent = existing
          } else {
            const created = await createFolder(seg, parent)
            folderMap.set(acc, created)
            parent = created
          }
        }
        return parent
      }

      for (const entry of fileEntries) {
        const targetFolderId = await ensureDir(entry.parentPath)
        const data = parsed.extractEntry(entry.path)
        await uploadRawBytes(data, entry.name, guessMimeFromName(entry.name), targetFolderId)
      }
      toast.success(`Extracted ${fileEntries.length} files into "${folderName}"`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to extract archive to cloud.')
    } finally {
      setExtracting(false)
    }
  }

  const TEXT_PREVIEW_EXTS = new Set([
    'txt', 'md', 'mdx', 'json', 'csv', 'tsv', 'xml', 'yaml', 'yml', 'toml',
    'ini', 'env', 'log', 'conf', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx',
    'py', 'rb', 'go', 'rs', 'java', 'c', 'cpp', 'cc', 'h', 'hpp', 'cs',
    'php', 'sh', 'bash', 'zsh', 'sql', 'html', 'htm', 'css', 'scss', 'svg',
  ])

  const handlePreviewEntry = (entry: ArchiveEntry) => {
    if (previewEntry?.imageUrl) URL.revokeObjectURL(previewEntry.imageUrl)
    try {
      const data = parsed.extractEntry(entry.path)
      const mime = guessMimeFromName(entry.name)
      const category = inferFileCategory(entry.name, mime)
      const ext = entry.name.split('.').pop()?.toLowerCase() ?? ''

      if (category === 'image') {
        const imageUrl = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: mime }))
        setPreviewEntry({ entry, imageUrl })
        return
      }
      if (category === 'code' || TEXT_PREVIEW_EXTS.has(ext) || mime.startsWith('text/')) {
        const text = new TextDecoder().decode(data.slice(0, 250_000))
        setPreviewEntry({ entry, text })
        return
      }
      handleDownloadEntry(entry)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Unable to preview "${entry.name}"`)
    }
  }

  return (
    <div className="space-y-3">
      {/* Top archive summary + Extract All */}
      <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-surface-subtle p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
          <Badge variant="outline" className="font-mono uppercase">
            {parsed.format}
          </Badge>
          <span className="font-mono tabular-nums text-foreground">
            {fileEntries.length} {fileEntries.length === 1 ? 'file' : 'files'}
          </span>
          <span>·</span>
          <span className="font-mono tabular-nums">
            Uncompressed: {formatBytes(totalUncompressed)}
          </span>
        </div>

        {!readOnly && (
          <Button
            type="button"
            size="sm"
            disabled={extracting || fileEntries.length === 0}
            onClick={() => void handleExtractAllToDrive()}
          >
            {extracting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FolderUp className="h-3.5 w-3.5" />
            )}
            Extract all to Cloud Folder
          </Button>
        )}
      </div>

      {/* Breadcrumbs + Search */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <nav className="flex flex-wrap items-center gap-1 text-[12px] text-muted-foreground">
          <button
            type="button"
            onClick={() => setCurrentPath('')}
            className="rounded px-1.5 py-0.5 font-medium text-foreground hover:bg-accent cursor-pointer"
          >
            {fileName}
          </button>
          {breadcrumbs.map((seg, idx) => {
            const path = breadcrumbs.slice(0, idx + 1).join('/')
            return (
              <React.Fragment key={path}>
                <ChevronRight className="h-3.5 w-3.5" />
                <button
                  type="button"
                  onClick={() => setCurrentPath(path)}
                  className="rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  {seg}
                </button>
              </React.Fragment>
            )
          })}
        </nav>

        <div className="relative sm:w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search inside archive..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      {/* Optional inline entry preview */}
      {previewEntry && (
        <div className="overflow-hidden rounded-lg border border-border bg-background">
          <div className="flex items-center justify-between border-b border-border-subtle bg-surface-subtle px-3 py-1.5 text-[12px]">
            <span className="truncate font-mono font-medium text-foreground">
              Preview: {previewEntry.entry.path}
            </span>
            <button
              type="button"
              onClick={() => setPreviewEntry(null)}
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Close preview
            </button>
          </div>
          {previewEntry.imageUrl ? (
            <div className="flex max-h-60 items-center justify-center bg-surface-subtle/50 p-4">
              <img
                src={previewEntry.imageUrl}
                alt={previewEntry.entry.name}
                className="max-h-52 rounded object-contain"
              />
            </div>
          ) : (
            <pre className="max-h-52 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-foreground">
              {previewEntry.text}
            </pre>
          )}
        </div>
      )}

      {/* Archive entry list */}
      <div className="max-h-[42vh] overflow-y-auto rounded-lg border border-border bg-background divide-y divide-border-subtle">
        {visibleEntries.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-muted-foreground">
            No matching entries inside this folder.
          </div>
        ) : (
          visibleEntries.map((entry) => {
            const category = entry.isDirectory
              ? 'folder'
              : inferFileCategory(entry.name, guessMimeFromName(entry.name))
            return (
              <div
                key={entry.path}
                className="flex items-center justify-between gap-3 px-3 py-2 text-[13px] hover:bg-accent/45"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (entry.isDirectory) {
                      setSearch('')
                      setCurrentPath(entry.path)
                    } else {
                      handlePreviewEntry(entry)
                    }
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                >
                  <FileIcon category={category} size="sm" />
                  <span className="truncate font-medium text-foreground">{entry.name}</span>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="mr-1 font-mono text-[11.5px] tabular-nums text-muted-foreground">
                    {entry.isDirectory ? 'DIR' : formatBytes(entry.sizeBytes)}
                  </span>

                  {!entry.isDirectory && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        title="Preview entry"
                        onClick={() => handlePreviewEntry(entry)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        title="Extract to computer"
                        onClick={() => handleDownloadEntry(entry)}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                      {!readOnly && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={extracting}
                          title="Extract to Telegram Drive"
                          onClick={() => void handleUploadEntryToDrive(entry)}
                        >
                          <Upload className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
