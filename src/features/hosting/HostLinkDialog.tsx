import * as React from 'react'
import {
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Info,
  Link2,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { FileIcon } from '@/features/files/FileIcon'
import { formatCategoryLabel } from '@/features/files/types'
import {
  buildHostingLinks,
  bytesToDataUri,
  checkHostingRelayHealth,
  INLINE_DATA_URI_MAX_BYTES,
  type RelayHealthStatus,
} from '@/lib/files/hosting-utils'
import { downloadDriveItemBytes } from '@/lib/telegram/drive-service'
import { cn, formatBytes } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

function LinkCopyCard({
  label,
  hint,
  value,
  primary = false,
  actions,
}: {
  label: string
  hint?: string
  value: string
  primary?: boolean
  actions?: React.ReactNode
}) {
  const [copied, setCopied] = React.useState(false)

  const handleCopy = async () => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.success(`Copied ${label}`)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Browser blocked clipboard access.')
    }
  }

  return (
    <div
      className={cn(
        'space-y-2.5 rounded-xl border p-3.5',
        primary
          ? 'border-primary/30 bg-primary/[0.05]'
          : 'border-border bg-surface-subtle/60',
      )}
    >
      <div className="min-w-0">
        <p className="text-[12.5px] font-semibold text-foreground">{label}</p>
        {hint && <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">{hint}</p>}
      </div>

      <div className="flex items-center gap-2">
        <Input
          readOnly
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          className="h-8.5 bg-background font-mono text-[11.5px]"
        />
        <Button
          type="button"
          size="sm"
          variant={primary ? 'default' : 'outline'}
          onClick={() => void handleCopy()}
          className="shrink-0"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy link'}
        </Button>
      </div>

      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  )
}

export function HostLinkDialog() {
  const hostItemId = useWorkspaceStore((s) => s.hostItemId)
  const setHostItemId = useWorkspaceStore((s) => s.setHostItemId)
  const items = useWorkspaceStore((s) => s.items)
  const setTargetPickerOpen = useWorkspaceStore((s) => s.setTargetPickerOpen)

  const storageTarget = useAuthStore((s) => s.storageTarget)
  const hostingRelayUrl = useAuthStore((s) => s.hostingRelayUrl)

  const item = React.useMemo(
    () => items.find((i) => i.id === hostItemId) ?? null,
    [items, hostItemId],
  )

  const [health, setHealth] = React.useState<RelayHealthStatus | null>(null)
  const [checkingHealth, setCheckingHealth] = React.useState(false)
  const [showRelayHelp, setShowRelayHelp] = React.useState(true)
  const [dataUriState, setDataUriState] = React.useState<{ itemId: string; uri: string } | null>(
    null,
  )
  const [generatingUri, setGeneratingUri] = React.useState(false)

  const dataUri =
    dataUriState && hostItemId && dataUriState.itemId === hostItemId ? dataUriState.uri : null

  const runHealthCheck = React.useCallback(async () => {
    setCheckingHealth(true)
    const result = await checkHostingRelayHealth(hostingRelayUrl)
    setHealth(result)
    setCheckingHealth(false)
  }, [hostingRelayUrl])

  React.useEffect(() => {
    if (!hostItemId) return
    let cancelled = false
    void (async () => {
      const result = await checkHostingRelayHealth(hostingRelayUrl)
      if (!cancelled) {
        setHealth(result)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [hostItemId, hostingRelayUrl])

  const links = item
    ? buildHostingLinks({
        item,
        target: storageTarget,
        baseUrl: hostingRelayUrl,
      })
    : null

  const isSavedMessages = storageTarget?.kind === 'saved' || storageTarget?.peerId === 'me'
  const cdnReady = Boolean(links?.rawInlineUrl && health?.configured && !isSavedMessages)

  const isImage = item?.category === 'image'
  const isVideo = item?.category === 'video'
  const isAudio = item?.category === 'audio'
  const isEmbeddableMedia = isImage || isVideo || isAudio

  const copySnippet = async (title: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`Copied ${title}`)
    } catch {
      toast.error('Clipboard access denied by browser.')
    }
  }

  const handleGenerateDataUri = async () => {
    if (!item?.messageId) return
    if (item.sizeBytes > INLINE_DATA_URI_MAX_BYTES) {
      toast.error('Inline image embeds work for files up to 2 MB.')
      return
    }
    setGeneratingUri(true)
    try {
      const bytes = await downloadDriveItemBytes({ messageId: item.messageId })
      const uri = await bytesToDataUri(bytes, item.mimeType)
      setDataUriState({ itemId: item.id, uri })
      toast.success('Inline embed ready to copy')
    } catch {
      toast.error('Unable to download file bytes from Telegram.')
    } finally {
      setGeneratingUri(false)
    }
  }

  const safeNameAttr = item?.name.replace(/"/g, '&quot;') ?? 'file'

  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => !open && setHostItemId(null)}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        {item && links && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Share2 className="h-3.5 w-3.5" />
                </span>
                Share &amp; Hosting Links
              </DialogTitle>
              <DialogDescription>
                {isImage
                  ? 'Show this image in any website or share a direct download link.'
                  : isVideo || isAudio
                    ? 'Stream directly in HTML5 players or share an instant download button.'
                    : 'Share or place this instant zero-redirect link on your Download button.'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {/* File Identity Header */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-subtle/70 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileIcon category={item.category} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-foreground">{item.name}</p>
                    <p className="text-[11.5px] text-muted-foreground">
                      {formatCategoryLabel(item.category, item.extension)} ·{' '}
                      <span className="font-mono tabular-nums">{formatBytes(item.sizeBytes)}</span>
                    </p>
                  </div>
                </div>

                {cdnReady ? (
                  <Badge className="shrink-0 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/12 dark:text-emerald-300">
                    Public CDN Ready
                  </Badge>
                ) : (
                  <Badge variant="outline" className="shrink-0 text-muted-foreground">
                    App Link
                  </Badge>
                )}
              </div>

              {/* Notice for non-media files explaining browser src limits */}
              {!isEmbeddableMedia && (
                <div className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-subtle/60 px-3.5 py-2.5 text-[12px] text-muted-foreground">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <p>
                    Browsers only play images, videos, and audio inside{' '}
                    <code className="font-mono text-foreground">src="..."</code> tags. Use the
                    direct download link below on a <strong className="font-medium text-foreground">Download</strong>{' '}
                    button so clicking it starts saving immediately with no redirects.
                  </p>
                </div>
              )}

              {/* PUBLIC CDN CARDS (active when Vercel bot relay is configured for a Channel/Group) */}
              {cdnReady && links.rawInlineUrl && links.rawDownloadUrl && (
                <>
                  {isEmbeddableMedia && (
                    <LinkCopyCard
                      primary
                      label={
                        isImage
                          ? 'Image src Link (Shows directly in <img>)'
                          : isVideo
                            ? 'Video src Stream Link (Plays in <video>)'
                            : 'Audio src Stream Link (Plays in <audio>)'
                      }
                      hint="Drop this URL directly into your HTML src attribute — streams straight with no redirect."
                      value={links.rawInlineUrl}
                      actions={
                        <>
                          {isImage && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  void copySnippet(
                                    '<img> code',
                                    `<img src="${links.rawInlineUrl}" alt="${safeNameAttr}" />`,
                                  )
                                }
                              >
                                <Code2 className="h-3 w-3" />
                                Copy &lt;img&gt;
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  void copySnippet(
                                    'Markdown image',
                                    `![${item.name}](${links.rawInlineUrl})`,
                                  )
                                }
                              >
                                Markdown
                              </Button>
                            </>
                          )}

                          {isVideo && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                void copySnippet(
                                  '<video> player code',
                                  `<video src="${links.rawInlineUrl}" controls playsinline></video>`,
                                )
                              }
                            >
                              <Code2 className="h-3 w-3" />
                              Copy &lt;video&gt;
                            </Button>
                          )}

                          {isAudio && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                void copySnippet(
                                  '<audio> player code',
                                  `<audio src="${links.rawInlineUrl}" controls></audio>`,
                                )
                              }
                            >
                              <Code2 className="h-3 w-3" />
                              Copy &lt;audio&gt;
                            </Button>
                          )}

                          <Button type="button" variant="ghost" size="sm" asChild>
                            <a href={links.rawInlineUrl} target="_blank" rel="noreferrer">
                              <ExternalLink className="h-3 w-3" />
                              Preview link
                            </a>
                          </Button>
                        </>
                      }
                    />
                  )}

                  <LinkCopyCard
                    primary={!isEmbeddableMedia}
                    label="Instant Download Link (Background · No Webpage Opens)"
                    hint="Put this inside any Download button — clicking starts the browser download directly in the background with zero redirects."
                    value={links.rawDownloadUrl}
                    actions={
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void copySnippet(
                              'Download button HTML',
                              `<a href="${links.rawDownloadUrl}" download="${safeNameAttr}"><button type="button">Download</button></a>`,
                            )
                          }
                        >
                          <Download className="h-3 w-3" />
                          Copy Download Button HTML
                        </Button>
                      </>
                    }
                  />
                </>
              )}

              {/* ALWAYS-AVAILABLE CLIENT / APP LINKS */}
              <div className="space-y-3">
                <LinkCopyCard
                  primary={!cdnReady && isEmbeddableMedia}
                  label="Fylune Share Link"
                  hint="Opens this file inside your signed-in Fylune drive."
                  value={links.appOpenUrl}
                  actions={
                    links.telegramLink ? (
                      <Button type="button" variant="outline" size="sm" asChild>
                        <a href={links.telegramLink} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-3 w-3" />
                          Open in Telegram
                        </a>
                      </Button>
                    ) : undefined
                  }
                />

                {!cdnReady && (
                  <LinkCopyCard
                    primary={!isEmbeddableMedia}
                    label="Session Download Link (Opens Tab to Download)"
                    hint="Without a Bot CDN configured below, clicking this link opens Fylune briefly to fetch the file from your Telegram session."
                    value={links.appDownloadUrl}
                  />
                )}
              </div>

              {/* Zero-server Inline Data URL for small images / assets (<= 2 MB) */}
              {isImage && item.messageId && item.sizeBytes <= INLINE_DATA_URI_MAX_BYTES && (
                <div className="space-y-2.5 rounded-xl border border-border bg-background p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                      <div>
                        <p className="text-[12.5px] font-medium text-foreground">
                          Zero-Server Image Embed
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          Creates an inline <code className="font-mono">data:</code> URL for{' '}
                          <code className="font-mono">&lt;img src="..."&gt;</code> with no server
                          needed.
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={generatingUri}
                      onClick={() => void handleGenerateDataUri()}
                    >
                      {generatingUri ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      {dataUri ? 'Refresh' : 'Create embed'}
                    </Button>
                  </div>

                  {dataUri && (
                    <LinkCopyCard
                      label="Inline Image Data URL"
                      value={dataUri}
                      actions={
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void copySnippet(
                              '<img> HTML code',
                              `<img src="${dataUri}" alt="${safeNameAttr}" />`,
                            )
                          }
                        >
                          <Code2 className="h-3 w-3" />
                          Copy &lt;img&gt;
                        </Button>
                      }
                    />
                  )}
                </div>
              )}

              {/* Clear 3-step Setup Instructions when CDN relay isn't active */}
              {!cdnReady && (
                <div className="rounded-xl border border-border bg-surface-subtle/50">
                  <button
                    type="button"
                    onClick={() => setShowRelayHelp((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[12px] font-medium text-foreground transition-colors hover:bg-accent/50 cursor-pointer"
                  >
                    <span>Enable Background Downloads &amp; &lt;img&gt; / &lt;video&gt; CDN Links (No Webpage Opens)</span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150',
                        showRelayHelp && 'rotate-180',
                      )}
                    />
                  </button>

                  {showRelayHelp && (
                    <div className="space-y-3 border-t border-border-subtle px-3.5 py-3 text-[12px] leading-relaxed text-muted-foreground">
                      <ol className="list-decimal space-y-1.5 pl-4">
                        <li>
                          Create a bot with <strong className="text-foreground">@BotFather</strong> and
                          copy its token.
                        </li>
                        <li>
                          {isSavedMessages ? (
                            <>
                              Switch storage from <strong className="text-foreground">Saved Messages</strong> to a{' '}
                              <strong className="text-foreground">Channel or Group</strong> and add the bot
                              as Administrator.
                            </>
                          ) : (
                            <>
                              Add that bot as <strong className="text-foreground">Administrator</strong> in{' '}
                              <strong className="text-foreground">{storageTarget?.title}</strong>.
                            </>
                          )}
                        </li>
                        <li>
                          Add <code className="font-mono text-foreground">TELEGRAM_BOT_TOKEN=your_token</code> to{' '}
                          <code className="font-mono text-foreground">.env.local</code> (when running locally)
                          or <strong className="text-foreground">Vercel Environment Variables</strong>, then
                          restart/redeploy. Your links become silent <code className="font-mono text-foreground">/cdn/...</code>{' '}
                          URLs that download in the background with zero page opening.
                        </li>
                      </ol>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {isSavedMessages && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setHostItemId(null)
                              window.setTimeout(() => setTargetPickerOpen(true), 20)
                            }}
                          >
                            Switch to Channel / Group
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={checkingHealth}
                          onClick={() => void runHealthCheck()}
                        >
                          <RefreshCw
                            className={cn('h-3 w-3', checkingHealth && 'animate-spin')}
                          />
                          Check CDN status
                        </Button>
                        {health && !health.configured && (
                          <span className="text-[11px] text-muted-foreground">
                            CDN not detected on this URL yet
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setHostItemId(null)}>
                Close
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
