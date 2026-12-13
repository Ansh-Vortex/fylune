import * as React from 'react'
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Folder,
  FolderArchive,
  HardDrive,
  Loader2,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useTheme } from '@/app/useTheme'
import { BrandLogo } from '@/components/BrandLogo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { FileIcon } from '@/features/files/FileIcon'
import {
  extractExtension,
  formatCategoryLabel,
  inferFileCategory,
  type FileCategory,
} from '@/features/files/types'
import { ArchiveExplorer } from '@/features/viewer/ArchiveExplorer'
import { AudioPlayer } from '@/features/viewer/AudioPlayer'
import { ImageLightbox } from '@/features/viewer/ImageLightbox'
import { PdfViewer } from '@/features/viewer/PdfViewer'
import { TextCodeViewer } from '@/features/viewer/TextCodeViewer'
import { VideoPlayer } from '@/features/viewer/VideoPlayer'
import { streamZipFilesToDownload } from '@/lib/files/archive-utils'
import {
  checkHostingRelayHealth,
  fetchPublishedShareBundle,
  type RelayHealthStatus,
} from '@/lib/files/hosting-utils'
import {
  buildSharedFileCdnUrl,
  decodeShareBundle,
  decodeShortSharePointer,
  type PublicShareBundle,
  type SharedBundleFile,
} from '@/lib/files/share-bundle'
import { formatBytes, formatRelativeDate } from '@/lib/utils'

interface PublicShareViewProps {
  token: string
  onExitToApp: () => void
}

interface EnrichedShareFile {
  raw: SharedBundleFile
  key: string
  category: FileCategory
  extension: string | null
  inlineUrl: string
  downloadUrl: string
  canPreview: boolean
  needsByteFetch: boolean
}

const TEXT_PREVIEW_EXTENSIONS = new Set([
  'txt',
  'md',
  'mdx',
  'json',
  'csv',
  'tsv',
  'xml',
  'yaml',
  'yml',
  'toml',
  'ini',
  'env',
  'log',
  'conf',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'py',
  'rb',
  'go',
  'rs',
  'java',
  'c',
  'cpp',
  'cc',
  'h',
  'hpp',
  'cs',
  'php',
  'sh',
  'bash',
  'zsh',
  'sql',
  'html',
  'htm',
  'css',
  'scss',
  'svg',
])

function isPreviewableShareFile(
  category: FileCategory,
  ext: string | null,
  mime: string,
): { canPreview: boolean; needsByteFetch: boolean } {
  if (category === 'video' || category === 'image' || category === 'audio') {
    return { canPreview: true, needsByteFetch: false }
  }
  if (ext === 'pdf' || mime === 'application/pdf') {
    return { canPreview: true, needsByteFetch: true }
  }
  if (ext === 'zip' || ext === 'gz') {
    return { canPreview: true, needsByteFetch: true }
  }
  if (
    category === 'code' ||
    (ext !== null && TEXT_PREVIEW_EXTENSIONS.has(ext)) ||
    mime.startsWith('text/')
  ) {
    return { canPreview: true, needsByteFetch: true }
  }
  return { canPreview: false, needsByteFetch: false }
}

function PublicPreviewDialog({
  file,
  allPreviewable,
  onSelectFile,
  onClose,
}: {
  file: EnrichedShareFile | null
  allPreviewable: EnrichedShareFile[]
  onSelectFile: (next: EnrichedShareFile | null) => void
  onClose: () => void
}) {
  const [fetched, setFetched] = React.useState<{
    key: string
    bytes: Uint8Array
    blobUrl: string
  } | null>(null)
  const [loadingKey, setLoadingKey] = React.useState<string | null>(null)
  const [fetchError, setFetchError] = React.useState<{ key: string; message: string } | null>(null)

  const fileKey = file?.key ?? null
  const fileUrl = file?.inlineUrl ?? null
  const needsFetch = Boolean(file?.needsByteFetch)
  const isPdf = Boolean(file && (file.extension === 'pdf' || file.raw.m === 'application/pdf'))

  React.useEffect(() => {
    if (!fileKey || !fileUrl || !needsFetch) return
    const controller = new AbortController()
    let createdUrl: string | null = null

    const timer = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        setLoadingKey(fileKey)
      }
    }, 50)

    void fetch(fileUrl, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Relay returned HTTP ${res.status}`)
        }
        const buf = await res.arrayBuffer()
        const bytes = new Uint8Array(buf)
        window.clearTimeout(timer)
        if (controller.signal.aborted) return
        createdUrl = isPdf
          ? URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }))
          : ''
        setFetched({ key: fileKey, bytes, blobUrl: createdUrl })
        setFetchError(null)
        setLoadingKey(null)
      })
      .catch((err) => {
        window.clearTimeout(timer)
        if (controller.signal.aborted) return
        setFetchError({
          key: fileKey,
          message: err instanceof Error ? err.message : 'Unable to load preview from relay.',
        })
        setLoadingKey(null)
      })

    return () => {
      window.clearTimeout(timer)
      controller.abort()
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl)
      }
    }
  }, [fileKey, fileUrl, isPdf, needsFetch])

  const currentIdx = file ? allPreviewable.findIndex((f) => f.key === file.key) : -1
  const prevFile = currentIdx > 0 ? (allPreviewable[currentIdx - 1] ?? null) : null
  const nextFile =
    currentIdx >= 0 && currentIdx < allPreviewable.length - 1
      ? (allPreviewable[currentIdx + 1] ?? null)
      : null

  React.useEffect(() => {
    if (!file) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return
      if (e.key === 'ArrowLeft' && prevFile) {
        e.preventDefault()
        onSelectFile(prevFile)
      } else if (e.key === 'ArrowRight' && nextFile) {
        e.preventDefault()
        onSelectFile(nextFile)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [file, nextFile, onSelectFile, prevFile])

  const activeFetched = file && fetched?.key === file.key ? fetched : null
  const activeError = file && fetchError?.key === file.key ? fetchError.message : null
  const isFetching = Boolean(file && needsFetch && loadingKey === file.key && !activeFetched)

  const renderBody = () => {
    if (!file) return null

    if (file.category === 'video') {
      return <VideoPlayer key={file.key} src={file.inlineUrl} title={file.raw.n} />
    }
    if (file.category === 'image') {
      return <ImageLightbox key={file.key} src={file.inlineUrl} alt={file.raw.n} />
    }
    if (file.category === 'audio') {
      return <AudioPlayer key={file.key} src={file.inlineUrl} title={file.raw.n} />
    }

    if (isFetching) {
      return (
        <div className="flex flex-col items-center justify-center rounded-lg border border-border-subtle bg-surface-subtle py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-foreground" />
          <p className="mt-3 text-[13px] font-medium text-foreground">Loading preview from relay…</p>
        </div>
      )
    }

    if (activeError) {
      return (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-8 text-center">
          <p className="text-[13.5px] font-medium text-destructive">{activeError}</p>
        </div>
      )
    }

    if (!activeFetched) return null

    if (isPdf) {
      return (
        <PdfViewer
          key={file.key}
          src={activeFetched.blobUrl}
          title={file.raw.n}
          onDownload={() => {
            const a = document.createElement('a')
            a.href = file.downloadUrl
            a.download = file.raw.n
            document.body.appendChild(a)
            a.click()
            a.remove()
          }}
        />
      )
    }

    if (file.extension === 'zip' || file.extension === 'gz') {
      return (
        <ArchiveExplorer
          key={file.key}
          bytes={activeFetched.bytes}
          fileName={file.raw.n}
          parentId={null}
          readOnly
        />
      )
    }

    const decoded = new TextDecoder().decode(activeFetched.bytes)
    return (
      <TextCodeViewer
        key={file.key}
        initialText={decoded}
        fileName={file.raw.n}
        canEdit={false}
        onSaveToTelegram={() => Promise.resolve()}
      />
    )
  }

  return (
    <Dialog
      open={file !== null}
      onOpenChange={(open) => {
        if (!open) {
          setFetched(null)
          onClose()
        }
      }}
    >
      <DialogContent className="max-w-4xl gap-4 p-4 sm:p-5">
        <DialogHeader className="pr-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <DialogTitle className="truncate text-[15px]">{file?.raw.n ?? 'Preview'}</DialogTitle>
              <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px]">
                {file && (
                  <>
                    <Badge variant="outline" className="font-mono text-[10.5px]">
                      {formatCategoryLabel(file.category, file.extension)}
                    </Badge>
                    <span className="font-mono tabular-nums">{formatBytes(file.raw.s)}</span>
                  </>
                )}
              </DialogDescription>
            </div>

            {file && (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Previous file"
                  disabled={!prevFile}
                  onClick={() => prevFile && onSelectFile(prevFile)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Next file"
                  disabled={!nextFile}
                  onClick={() => nextFile && onSelectFile(nextFile)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button type="button" size="sm" asChild>
                  <a href={file.downloadUrl} download={file.raw.n}>
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                </Button>
              </div>
            )}
          </div>
        </DialogHeader>

        {renderBody()}
      </DialogContent>
    </Dialog>
  )
}

export function PublicShareView({ token, onExitToApp }: PublicShareViewProps) {
  const { resolvedTheme, setTheme } = useTheme()

  // Share pages hold users' files: keep them out of search results.
  React.useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])
  const shortPointer = React.useMemo(() => decodeShortSharePointer(token), [token])
  const inlineBundle = React.useMemo<PublicShareBundle | null>(
    () => decodeShareBundle(token),
    [token],
  )
  const [resolvedRemote, setResolvedRemote] = React.useState<{
    token: string
    bundle: PublicShareBundle
  } | null>(null)
  const [remoteError, setRemoteError] = React.useState<{ token: string; message: string } | null>(
    null,
  )
  const [reloadNonce, setReloadNonce] = React.useState(0)

  React.useEffect(() => {
    if (!shortPointer) return
    const controller = new AbortController()
    void fetchPublishedShareBundle(shortPointer, controller.signal)
      .then((loaded) => {
        if (controller.signal.aborted) return
        setResolvedRemote({ token, bundle: loaded })
        setRemoteError(null)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setRemoteError({
          token,
          message:
            err instanceof Error
              ? err.message
              : 'Unable to fetch shared bundle from Telegram relay.',
        })
      })
    return () => controller.abort()
  }, [reloadNonce, shortPointer, token])

  const bundle: PublicShareBundle | null = shortPointer
    ? resolvedRemote?.token === token
      ? resolvedRemote.bundle
      : null
    : inlineBundle
  const activeRemoteError =
    shortPointer && remoteError?.token === token ? remoteError.message : null
  const isResolvingShort = Boolean(shortPointer && !bundle && !activeRemoteError)

  const [relayHealth, setRelayHealth] = React.useState<RelayHealthStatus | null>(null)
  const [search, setSearch] = React.useState('')
  const [sortBy, setSortBy] = React.useState<'name' | 'size'>('name')
  const [sortAsc, setSortAsc] = React.useState(true)
  const [selectedKeys, setSelectedKeys] = React.useState<string[]>([])
  const [previewFile, setPreviewFile] = React.useState<EnrichedShareFile | null>(null)
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null)
  const [zipProgress, setZipProgress] = React.useState<{
    doneFiles: number
    totalFiles: number
    bytesDone: number
    bytesTotal: number
  } | null>(null)
  const zipAbortRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    if (!bundle) return
    let active = true
    void checkHostingRelayHealth(bundle.r, bundle.bt).then((status) => {
      if (active) setRelayHealth(status)
    })
    return () => {
      active = false
    }
  }, [bundle])

  React.useEffect(() => {
    return () => {
      zipAbortRef.current?.abort()
    }
  }, [])

  const enrichedFiles = React.useMemo<EnrichedShareFile[]>(() => {
    if (!bundle) return []
    return bundle.f.map((raw, idx) => {
      const ext = extractExtension(raw.n)
      const category = inferFileCategory(raw.n, raw.m)
      const { canPreview, needsByteFetch } = isPreviewableShareFile(category, ext, raw.m)
      return {
        raw,
        key: `${raw.id}-${idx}`,
        category,
        extension: ext,
        inlineUrl: buildSharedFileCdnUrl(bundle, raw, false),
        downloadUrl: buildSharedFileCdnUrl(bundle, raw, true),
        canPreview,
        needsByteFetch,
      }
    })
  }, [bundle])

  const visibleFiles = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = q
      ? enrichedFiles.filter(
          (f) =>
            f.raw.n.toLowerCase().includes(q) ||
            (f.raw.p?.toLowerCase().includes(q) ?? false),
        )
      : enrichedFiles

    return [...filtered].sort((a, b) => {
      const cmp =
        sortBy === 'size'
          ? a.raw.s - b.raw.s
          : a.raw.n.localeCompare(b.raw.n, undefined, { sensitivity: 'base' })
      return sortAsc ? cmp : -cmp
    })
  }, [enrichedFiles, search, sortAsc, sortBy])

  const previewableFiles = React.useMemo(
    () => visibleFiles.filter((f) => f.canPreview),
    [visibleFiles],
  )

  const totalBytes = React.useMemo(
    () => enrichedFiles.reduce((acc, f) => acc + f.raw.s, 0),
    [enrichedFiles],
  )

  if (isResolvingShort) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface-subtle px-4">
        <Loader2 className="h-6 w-6 animate-spin text-foreground" />
        <p className="text-[13px] font-medium text-muted-foreground">
          Loading shared bundle from Telegram relay…
        </p>
      </div>
    )
  }

  if (activeRemoteError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface-subtle px-4">
        <div className="w-full max-w-md rounded-xl border border-border bg-background p-6 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/10 text-destructive">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
            Could not load short share bundle
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            {activeRemoteError}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2">
            <Button type="button" variant="outline" onClick={() => setReloadNonce((n) => n + 1)}>
              Retry
            </Button>
            <Button type="button" onClick={onExitToApp}>
              <HardDrive className="h-3.5 w-3.5" />
              Open Fylune
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (!bundle) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface-subtle px-4">
        <div className="w-full max-w-md rounded-xl border border-border bg-background p-6 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-subtle text-muted-foreground">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
            Share link is invalid or incomplete
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            This Fylune public share link could not be decoded. Ask the sender for a fresh share
            link or open Fylune directly.
          </p>
          <Button type="button" className="mt-5" onClick={onExitToApp}>
            <HardDrive className="h-3.5 w-3.5" />
            Open Fylune
          </Button>
        </div>
      </div>
    )
  }

  const allSelected =
    visibleFiles.length > 0 && visibleFiles.every((f) => selectedKeys.includes(f.key))
  const someSelected = selectedKeys.length > 0 && !allSelected
  const targetDownloadFiles =
    selectedKeys.length > 0
      ? enrichedFiles.filter((f) => selectedKeys.includes(f.key))
      : enrichedFiles
  const targetDownloadBytes = targetDownloadFiles.reduce((acc, f) => acc + f.raw.s, 0)
  const singleFile = enrichedFiles.length === 1 ? enrichedFiles[0] : null
  const isZipping = zipProgress !== null

  const toggleOne = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    )
  }

  const toggleAllVisible = (checked: boolean) => {
    if (checked) {
      setSelectedKeys(visibleFiles.map((f) => f.key))
    } else {
      setSelectedKeys([])
    }
  }

  const handleCopyUrl = async (key: string, label: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedKey(key)
      toast.success(`Copied ${label}`)
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600)
    } catch {
      toast.error('Browser blocked clipboard access.')
    }
  }

  const handleBatchZipDownload = async () => {
    if (targetDownloadFiles.length === 0 || isZipping) return

    const controller = new AbortController()
    zipAbortRef.current = controller
    const filesTotal = targetDownloadFiles.length
    const bytesTotal = targetDownloadBytes
    setZipProgress({ doneFiles: 0, totalFiles: filesTotal, bytesDone: 0, bytesTotal })

    try {
      const safeName = bundle.t.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'fylune-share'
      const zipFileName = safeName.toLowerCase().endsWith('.zip') ? safeName : `${safeName}.zip`

      const { fileCount } = await streamZipFilesToDownload({
        zipFileName,
        files: targetDownloadFiles.map((entry) => ({
          path: entry.raw.p ? `${entry.raw.p}/${entry.raw.n}` : entry.raw.n,
          url: entry.inlineUrl,
        })),
        estimatedBytes: bytesTotal,
        signal: controller.signal,
        onProgress: ({ doneFiles, totalFiles, bytesDone }) => {
          setZipProgress({
            doneFiles,
            totalFiles,
            bytesDone,
            bytesTotal: Math.max(bytesTotal, bytesDone),
          })
        },
      })
      toast.success(`Downloaded "${zipFileName}" (${fileCount} files)`)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        toast.info('Bundle download cancelled')
      } else {
        toast.error(err instanceof Error ? err.message : 'Unable to bundle files for download.')
      }
    } finally {
      setZipProgress(null)
      zipAbortRef.current = null
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface-subtle text-foreground">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-13 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" />
            <Badge variant="outline" className="hidden text-[11px] sm:inline-flex">
              Public Share
            </Badge>
            {relayHealth && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-0.5 text-[11px] text-muted-foreground">
                <span
                  className={
                    relayHealth.configured
                      ? 'h-1.5 w-1.5 rounded-full bg-emerald-500'
                      : 'h-1.5 w-1.5 rounded-full bg-amber-500'
                  }
                />
                {relayHealth.configured
                  ? `Relay Online · up to ${formatBytes(relayHealth.maxBytes)}`
                  : 'Relay Offline'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle color theme"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            <Button type="button" variant="outline" size="sm" onClick={onExitToApp}>
              Open Fylune
            </Button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {/* GoFile-Style Bundle Summary Card */}
        <section className="rounded-xl border border-border bg-background p-5 shadow-2xs sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-subtle text-foreground">
                {singleFile ? (
                  <FileIcon category={singleFile.category} size="lg" />
                ) : (
                  <FolderArchive className="h-6 w-6 text-foreground" />
                )}
              </div>

              <div className="min-w-0 space-y-1">
                <h1 className="truncate text-[19px] font-semibold tracking-[-0.02em] text-foreground">
                  {bundle.t}
                </h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground">
                  <span className="font-mono font-medium tabular-nums text-foreground">
                    {enrichedFiles.length} {enrichedFiles.length === 1 ? 'file' : 'files'}
                  </span>
                  <span>·</span>
                  <span className="font-mono font-medium tabular-nums text-foreground">
                    Total {formatBytes(totalBytes)}
                  </span>
                  <span>·</span>
                  <span>Shared {formatRelativeDate(bundle.d)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {singleFile ? (
                <>
                  {singleFile.canPreview && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPreviewFile(singleFile)}
                    >
                      <Eye className="h-4 w-4" />
                      Preview
                    </Button>
                  )}
                  <Button type="button" asChild>
                    <a href={singleFile.downloadUrl} download={singleFile.raw.n}>
                      <Download className="h-4 w-4" />
                      Download ({formatBytes(singleFile.raw.s)})
                    </a>
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      void handleCopyUrl('page-url', 'Share page link', window.location.href)
                    }
                  >
                    {copiedKey === 'page-url' ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    Copy link
                  </Button>
                  <Button
                    type="button"
                    disabled={isZipping}
                    onClick={() => void handleBatchZipDownload()}
                  >
                    {isZipping ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                    {selectedKeys.length > 0
                      ? `Download Selected ZIP (${selectedKeys.length} · ${formatBytes(targetDownloadBytes)})`
                      : `Download All (.zip · ${formatBytes(totalBytes)})`}
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Live multi-file ZIP bundle progress */}
          {zipProgress && (
            <div className="mt-4 space-y-1.5 rounded-lg border border-border-subtle bg-surface-subtle p-3">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="font-medium text-foreground">
                  Packing file {Math.min(zipProgress.doneFiles + 1, zipProgress.totalFiles)} of{' '}
                  {zipProgress.totalFiles}…
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums text-muted-foreground">
                    {formatBytes(zipProgress.bytesDone)} / {formatBytes(zipProgress.bytesTotal)}
                  </span>
                  <button
                    type="button"
                    aria-label="Cancel ZIP download"
                    onClick={() => zipAbortRef.current?.abort()}
                    className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all duration-150"
                  style={{
                    width: `${
                      zipProgress.bytesTotal > 0
                        ? Math.min(100, Math.round((zipProgress.bytesDone / zipProgress.bytesTotal) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Notice if host relay is not active */}
          {relayHealth && !relayHealth.configured && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-[12px] text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Direct file streaming is currently unavailable because the host&apos;s{' '}
                <code className="font-mono font-medium">TELEGRAM_BOT_TOKEN</code> relay is not
                configured on this origin.
              </p>
            </div>
          )}
        </section>

        {/* Files Table Card */}
        <section className="overflow-hidden rounded-xl border border-border bg-background shadow-2xs">
          {/* Search & Selection Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-subtle/60 px-4 py-2.5">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-foreground">
              <span>Files in this share</span>
              <Badge variant="secondary" className="font-mono text-[10.5px] tabular-nums">
                {visibleFiles.length}
              </Badge>
            </div>

            {enrichedFiles.length > 3 && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Filter shared files..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 bg-background pl-8 text-[12.5px]"
                />
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-subtle/40 text-[11.5px] font-medium text-muted-foreground">
                  {enrichedFiles.length > 1 && (
                    <th className="w-10 px-4 py-2.5">
                      <Checkbox
                        aria-label="Select all shared files"
                        checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                        onCheckedChange={(checked) => toggleAllVisible(Boolean(checked))}
                      />
                    </th>
                  )}
                  <th className="px-4 py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (sortBy === 'name') setSortAsc((p) => !p)
                        else {
                          setSortBy('name')
                          setSortAsc(true)
                        }
                      }}
                      className="inline-flex min-h-6 items-center gap-1 hover:text-foreground cursor-pointer"
                    >
                      Name
                      {sortBy === 'name' &&
                        (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                    </button>
                  </th>
                  <th className="hidden w-28 px-3 py-2.5 sm:table-cell">Type</th>
                  <th className="hidden w-28 px-3 py-1.5 sm:table-cell">
                    <button
                      type="button"
                      onClick={() => {
                        if (sortBy === 'size') setSortAsc((p) => !p)
                        else {
                          setSortBy('size')
                          setSortAsc(false)
                        }
                      }}
                      className="inline-flex min-h-6 items-center gap-1 hover:text-foreground cursor-pointer"
                    >
                      Size
                      {sortBy === 'size' &&
                        (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                    </button>
                  </th>
                  <th className="w-px whitespace-nowrap px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border-subtle">
                {visibleFiles.map((file) => {
                  const checked = selectedKeys.includes(file.key)
                  return (
                    <tr
                      key={file.key}
                      className="transition-colors hover:bg-accent/45"
                    >
                      {enrichedFiles.length > 1 && (
                        <td className="px-4 py-3">
                          <Checkbox
                            aria-label={`Select ${file.raw.n}`}
                            checked={checked}
                            onCheckedChange={() => toggleOne(file.key)}
                          />
                        </td>
                      )}

                      <td className="max-w-0 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <FileIcon category={file.category} size="md" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-foreground" title={file.raw.n}>
                              {file.raw.n}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground sm:hidden">
                              {formatBytes(file.raw.s)}
                            </p>
                            {file.raw.p && (
                              <p className="mt-0.5 inline-flex items-center gap-1 truncate font-mono text-[11px] text-muted-foreground">
                                <Folder className="h-3 w-3 text-amber-500" />
                                {file.raw.p}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="hidden px-3 py-3 sm:table-cell">
                        <span className="font-mono text-[11.5px] uppercase text-muted-foreground">
                          {file.extension ?? file.category}
                        </span>
                      </td>

                      <td className="hidden px-3 py-3 font-mono text-[12px] tabular-nums text-muted-foreground sm:table-cell">
                        {formatBytes(file.raw.s)}
                      </td>

                      <td className="w-px whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {file.canPreview && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setPreviewFile(file)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Preview</span>
                            </Button>
                          )}

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            title="Copy direct CDN link"
                            aria-label={`Copy direct link for ${file.raw.n}`}
                            onClick={() =>
                              void handleCopyUrl(file.key, file.raw.n, file.downloadUrl)
                            }
                          >
                            {copiedKey === file.key ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <ExternalLink className="h-3.5 w-3.5" />
                            )}
                          </Button>

                          <Button type="button" variant="outline" size="sm" asChild>
                            <a href={file.downloadUrl} download={file.raw.n}>
                              <Download className="h-3.5 w-3.5" />
                              <span className="hidden md:inline">Download</span>
                            </a>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-subtle bg-background py-4 text-center text-[11.5px] text-muted-foreground">
        Hosted via <strong className="font-medium text-foreground">Fylune</strong> · Direct Telegram
        MTProto CDN Relay
      </footer>

      <PublicPreviewDialog
        file={previewFile}
        allPreviewable={previewableFiles}
        onSelectFile={setPreviewFile}
        onClose={() => setPreviewFile(null)}
      />
    </div>
  )
}
