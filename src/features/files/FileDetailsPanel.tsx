import * as React from 'react'
import {
  Archive,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderOpen,
  Hash,
  Loader2,
  Pencil,
  RotateCcw,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { computeSha256Hex } from '@/lib/crypto/checksum'
import {
  resolveActiveProviderConfig,
  runAiCompletion,
  sanitizeSuggestedFileName,
} from '@/lib/ai/ai-gateway'
import { downloadDriveItemBytes } from '@/lib/telegram/drive-service'
import { cn, formatBytes, formatExactDateTime } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { FileIcon } from './FileIcon'
import { formatCategoryLabel, isSupportedArchiveItem } from './types'

export function FileDetailsPanel() {
  const storageTarget = useAuthStore((s) => s.storageTarget)
  const aiSettings = useAuthStore((s) => s.aiSettings)
  const items = useWorkspaceStore((s) => s.items)
  const inspectedItemId = useWorkspaceStore((s) => s.inspectedItemId)
  const detailsOpen = useWorkspaceStore((s) => s.detailsOpen)

  const setDetailsOpen = useWorkspaceStore((s) => s.setDetailsOpen)
  const openFolder = useWorkspaceStore((s) => s.openFolder)
  const openViewer = useWorkspaceStore((s) => s.openViewer)
  const downloadItem = useWorkspaceStore((s) => s.downloadItem)
  const downloadSelectionAsZip = useWorkspaceStore((s) => s.downloadSelectionAsZip)
  const toggleStar = useWorkspaceStore((s) => s.toggleStar)
  const trashItems = useWorkspaceStore((s) => s.trashItems)
  const restoreItems = useWorkspaceStore((s) => s.restoreItems)
  const setDeletePermanentIds = useWorkspaceStore((s) => s.setDeletePermanentIds)
  const setRenameItemId = useWorkspaceStore((s) => s.setRenameItemId)
  const renameItem = useWorkspaceStore((s) => s.renameItem)
  const updateItemDescription = useWorkspaceStore((s) => s.updateItemDescription)
  const setHostItemId = useWorkspaceStore((s) => s.setHostItemId)

  const [checksum, setChecksum] = React.useState<{ itemId: string; hash: string } | null>(null)
  const [hashing, setHashing] = React.useState(false)
  const [copiedHash, setCopiedHash] = React.useState(false)
  const [aiRunning, setAiRunning] = React.useState<'summary' | 'rename' | null>(null)
  const [suggestedRename, setSuggestedRename] = React.useState<{
    itemId: string
    name: string
  } | null>(null)

  const item = items.find((entry) => entry.id === inspectedItemId) ?? null
  const parentFolder = item?.parentId
    ? items.find((entry) => entry.id === item.parentId) ?? null
    : null

  const activeChecksum = item && checksum?.itemId === item.id ? checksum.hash : null
  const activeSuggestedRename =
    item && suggestedRename?.itemId === item.id ? suggestedRename.name : null
  const aiConfig = resolveActiveProviderConfig(aiSettings)

  const handleAiSummarize = async () => {
    if (!item?.messageId) return
    if (!aiConfig.ready) {
      toast.error('Configure a BYOK AI gateway in Settings first.')
      return
    }
    setAiRunning('summary')
    try {
      const canAttach = item.sizeBytes <= 18 * 1024 * 1024
      const bytes = canAttach
        ? await downloadDriveItemBytes({ messageId: item.messageId })
        : undefined
      const res = await runAiCompletion(aiSettings, {
        systemPrompt:
          'You are an expert file archivist. Summarize clearly in 1-2 concise sentences and append 2-4 relevant #tags at the end. No markdown headings.',
        prompt: `Analyze "${item.name}" (${item.mimeType}, ${formatBytes(item.sizeBytes)}) and write a short summary + #tags.`,
        attachment:
          canAttach && bytes
            ? { fileName: item.name, mimeType: item.mimeType, bytes }
            : undefined,
        maxTokens: 220,
      })
      await updateItemDescription(item.id, res.text.trim())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI summary failed')
    } finally {
      setAiRunning(null)
    }
  }

  const handleAiSmartRename = async () => {
    if (!item?.messageId) return
    if (!aiConfig.ready) {
      toast.error('Configure a BYOK AI gateway in Settings first.')
      return
    }
    setAiRunning('rename')
    try {
      const canAttach = item.sizeBytes <= 18 * 1024 * 1024
      const bytes = canAttach
        ? await downloadDriveItemBytes({ messageId: item.messageId })
        : undefined
      const res = await runAiCompletion(aiSettings, {
        systemPrompt:
          'Return ONLY a clean, descriptive lowercase kebab-case filename preserving the exact file extension. No quotes, no extra text.',
        prompt: `Suggest a descriptive filename for "${item.name}" (${item.mimeType}). Keep its extension.`,
        attachment:
          canAttach && bytes
            ? { fileName: item.name, mimeType: item.mimeType, bytes }
            : undefined,
        maxTokens: 48,
        temperature: 0.2,
      })
      const cleanName = sanitizeSuggestedFileName(res.text, item.name)
      setSuggestedRename({ itemId: item.id, name: cleanName })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Smart rename failed')
    } finally {
      setAiRunning(null)
    }
  }

  const handleComputeSha256 = async () => {
    if (!item?.messageId) return
    setHashing(true)
    try {
      const bytes = await downloadDriveItemBytes({ messageId: item.messageId })
      const hash = await computeSha256Hex(bytes)
      setChecksum({ itemId: item.id, hash })
    } catch {
      toast.error('Unable to compute SHA-256 checksum')
    } finally {
      setHashing(false)
    }
  }

  return (
    <AnimatePresence initial={false}>
      {detailsOpen && (
        <motion.aside
          key="details-panel"
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 18 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          aria-label="File details"
          className="fixed inset-y-0 right-0 z-40 flex w-[310px] max-w-[90vw] shrink-0 flex-col border-l border-border-subtle bg-background shadow-xl lg:static lg:z-auto lg:bg-surface-subtle/50 lg:shadow-none"
        >
          <div className="flex h-12 items-center justify-between border-b border-border-subtle px-4">
            <span className="text-[12.5px] font-medium text-foreground">Properties</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setDetailsOpen(false)}
              aria-label="Close properties panel"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {!item ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <p className="text-[13px] font-medium text-foreground">No item selected</p>
              <p className="mt-1 text-[12px] text-muted-foreground">
                Select any file or folder to inspect metadata, Telegram message info, or compute
                SHA-256 checksums.
              </p>
            </div>
          ) : (
            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              {/* Preview block */}
              <div className="flex flex-col items-center justify-center overflow-hidden rounded-lg border border-border-subtle bg-background p-4 text-center">
                {item.thumbUrl ? (
                  <img
                    src={item.thumbUrl}
                    alt={item.name}
                    className="max-h-36 w-full rounded-md object-contain"
                  />
                ) : (
                  <div className="py-2">
                    <FileIcon category={item.category} size="lg" />
                  </div>
                )}
                <p className="mt-3 w-full break-words text-[13.5px] font-medium text-foreground">
                  {item.name}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                  <Badge variant="outline">
                    {formatCategoryLabel(item.category, item.extension)}
                  </Badge>
                  {item.messageId && (
                    <Badge variant="secondary" className="font-mono text-[10.5px]">
                      msg #{item.messageId}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Primary actions */}
              <div className="flex flex-wrap gap-2">
                {item.category === 'folder' && !item.trashed ? (
                  <Button
                    type="button"
                    size="sm"
                    className="flex-1"
                    onClick={() => openFolder(item.id)}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Open
                  </Button>
                ) : item.category !== 'folder' ? (
                  <Button
                    type="button"
                    size="sm"
                    className="flex-1"
                    onClick={() => openViewer(item.id)}
                  >
                    {isSupportedArchiveItem(item) ? (
                      <Archive className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    {isSupportedArchiveItem(item) ? 'Browse' : 'Preview'}
                  </Button>
                ) : null}

                {!item.trashed && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="Download"
                    aria-label="Download"
                    onClick={() => {
                      if (item.category === 'folder') {
                        void downloadSelectionAsZip([item])
                      } else {
                        void downloadItem(item)
                      }
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                )}

                {!item.trashed && (item.messageId || item.category === 'folder') && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="Share link"
                    aria-label="Share link"
                    onClick={() => setHostItemId(item.id)}
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </Button>
                )}

                {!item.trashed && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Rename"
                    onClick={() => setRenameItemId(item.id)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}

                {!item.trashed && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={item.starred ? 'Remove from Starred' : 'Add to Starred'}
                    onClick={() => void toggleStar(item.id)}
                  >
                    <Star
                      className={cn(
                        'h-3.5 w-3.5',
                        item.starred && 'fill-amber-500 text-amber-500',
                      )}
                    />
                  </Button>
                )}
              </div>

              <Separator />

              {/* Metadata table */}
              <dl className="space-y-3 text-[12.5px]">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Storage</dt>
                  <dd className="max-w-[170px] truncate text-right font-medium text-foreground">
                    {storageTarget?.title ?? 'Telegram'}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Folder</dt>
                  <dd className="text-right font-medium text-foreground">
                    {item.trashed ? 'Trash' : parentFolder ? parentFolder.name : 'My Files'}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Size</dt>
                  <dd className="font-mono text-right tabular-nums text-foreground">
                    {item.category === 'folder'
                      ? `${item.itemCount ?? 0} items`
                      : formatBytes(item.sizeBytes)}
                  </dd>
                </div>

                {item.width && item.height && (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">Dimensions</dt>
                    <dd className="font-mono text-right tabular-nums text-foreground">
                      {item.width} × {item.height}
                    </dd>
                  </div>
                )}

                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">MIME type</dt>
                  <dd className="max-w-[170px] truncate text-right font-mono text-[11.5px] text-foreground">
                    {item.mimeType}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Modified</dt>
                  <dd className="text-right tabular-nums text-foreground">
                    {formatExactDateTime(item.modifiedAt)}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Created</dt>
                  <dd className="text-right tabular-nums text-foreground">
                    {formatExactDateTime(item.createdAt)}
                  </dd>
                </div>
              </dl>

              {item.description && (
                <>
                  <Separator />
                  <div className="space-y-1.5" data-testid="details-notes-box">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Notes &amp; AI Summary
                      </span>
                      {!item.trashed && (
                        <button
                          type="button"
                          onClick={() => void updateItemDescription(item.id, '')}
                          className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap rounded-md border border-border-subtle bg-surface p-2.5 text-[12px] leading-relaxed text-foreground">
                      {item.description}
                    </p>
                  </div>
                </>
              )}

              {item.telegramLink && (
                <>
                  <Separator />
                  <a
                    href={item.telegramLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-md border border-border-subtle bg-background px-3 py-2 text-[12px] font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    <span>Open in Telegram</span>
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                  </a>
                </>
              )}

              {/* SHA-256 Checksum utility */}
              {item.messageId && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-muted-foreground">
                        SHA-256 Checksum
                      </span>
                      {!activeChecksum && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={hashing}
                          onClick={() => void handleComputeSha256()}
                          className="h-7 text-[11.5px]"
                        >
                          {hashing ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Hash className="h-3 w-3" />
                          )}
                          Compute
                        </Button>
                      )}
                    </div>

                    {activeChecksum && (
                      <div className="flex items-start justify-between gap-2 rounded-md border border-border-subtle bg-background p-2 font-mono text-[11px] break-all text-foreground">
                        <span>{activeChecksum}</span>
                        <button
                          type="button"
                          aria-label="Copy SHA-256 hash"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(activeChecksum)
                              setCopiedHash(true)
                              window.setTimeout(() => setCopiedHash(false), 1500)
                            } catch {
                              toast.error('Clipboard permission unavailable')
                            }
                          }}
                          className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          {copiedHash ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {!item.trashed && (
                    <>
                      <Separator />
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                            AI Tools
                          </span>
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {aiConfig.preset.name}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="details-ai-summarize"
                            disabled={aiRunning !== null || !aiConfig.ready}
                            onClick={() => void handleAiSummarize()}
                            className="h-8 justify-start px-2.5 text-[11.5px]"
                          >
                            {aiRunning === 'summary' ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            Summarize
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="details-ai-rename"
                            disabled={aiRunning !== null || !aiConfig.ready}
                            onClick={() => void handleAiSmartRename()}
                            className="h-8 justify-start px-2.5 text-[11.5px]"
                          >
                            {aiRunning === 'rename' ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Wand2 className="h-3.5 w-3.5" />
                            )}
                            Smart Rename
                          </Button>
                        </div>

                        {!aiConfig.ready && (
                          <p className="text-[11px] text-muted-foreground">
                            Configure a BYOK key or Ollama in Settings to run AI tools.
                          </p>
                        )}

                        {activeSuggestedRename && (
                          <div
                            data-testid="details-ai-rename-preview"
                            className="rounded-lg border border-border-subtle bg-surface p-2 space-y-2"
                          >
                            <p className="text-[11px] text-muted-foreground">Suggested name:</p>
                            <p className="break-all font-mono text-[11.5px] font-medium text-foreground">
                              {activeSuggestedRename}
                            </p>
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                data-testid="details-ai-rename-apply"
                                onClick={async () => {
                                  await renameItem(item.id, activeSuggestedRename)
                                  setSuggestedRename(null)
                                  toast.success(`Renamed to ${activeSuggestedRename}`)
                                }}
                                className="h-7 flex-1 text-[11px]"
                              >
                                Apply
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setSuggestedRename(null)}
                                className="h-7 text-[11px]"
                              >
                                Dismiss
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}

              <Separator />

              <div className="space-y-2 pt-1">
                {item.trashed ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => void restoreItems([item.id])}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore from Trash
                    </Button>
                    {(!item.messageId || storageTarget?.canDeleteMessages) && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="w-full"
                        onClick={() => setDeletePermanentIds([item.id])}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete permanently
                      </Button>
                    )}
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => void trashItems([item.id])}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Move to Trash
                  </Button>
                )}
              </div>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
