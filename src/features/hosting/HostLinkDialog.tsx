import * as React from 'react'
import QRCode from 'qrcode'
import {
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderArchive,
  Globe,
  Info,
  Link2,
  Loader2,
  QrCode,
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
import { formatCategoryLabel, inferFileCategory } from '@/features/files/types'
import {
  buildHostingLinks,
  bytesToDataUri,
  checkHostingRelayHealth,
  INLINE_DATA_URI_MAX_BYTES,
  mintScopedShareTokens,
  normalizeHostingOrigin,
  verifyAndSealBotToken,
  type RelayHealthStatus,
} from '@/lib/files/hosting-utils'
import {
  buildPublicShareUrl,
  buildSharedFileCdnUrl,
  buildShortShareUrl,
  collectShareBundleFiles,
  defaultShareBundleTitle,
} from '@/lib/files/share-bundle'
import {
  downloadDriveItemBytes,
  publishShareBundleToChannel,
} from '@/lib/telegram/drive-service'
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
  const hostItemIds = useWorkspaceStore((s) => s.hostItemIds)
  const setHostItemIds = useWorkspaceStore((s) => s.setHostItemIds)
  const items = useWorkspaceStore((s) => s.items)
  const setTargetPickerOpen = useWorkspaceStore((s) => s.setTargetPickerOpen)

  const storageTarget = useAuthStore((s) => s.storageTarget)
  const hostingRelayUrl = useAuthStore((s) => s.hostingRelayUrl)
  const botToken = useAuthStore((s) => s.botToken)
  const setBotToken = useAuthStore((s) => s.setBotToken)

  const selectedItems = React.useMemo(
    () => items.filter((i) => hostItemIds.includes(i.id)),
    [items, hostItemIds],
  )
  const isOpen = hostItemIds.length > 0 && selectedItems.length > 0
  const selectionKey = hostItemIds.join(',')

  const sharedFiles = React.useMemo(
    () => collectShareBundleFiles(items, selectedItems),
    [items, selectedItems],
  )
  const totalSharedBytes = React.useMemo(
    () => sharedFiles.reduce((acc, f) => acc + f.s, 0),
    [sharedFiles],
  )

  const singleItem =
    selectedItems.length === 1 && selectedItems[0]?.category !== 'folder'
      ? (selectedItems[0] ?? null)
      : null

  const [health, setHealth] = React.useState<RelayHealthStatus | null>(null)
  const [checkingHealth, setCheckingHealth] = React.useState(false)
  const [showRelayHelp, setShowRelayHelp] = React.useState(true)
  const [titleDraft, setTitleDraft] = React.useState<{ key: string; value: string } | null>(null)
  const [shareCreatedAt] = React.useState(() => Date.now())
  const [dataUriState, setDataUriState] = React.useState<{ itemId: string; uri: string } | null>(
    null,
  )
  const [generatingUri, setGeneratingUri] = React.useState(false)
  const [scopedShare, setScopedShare] = React.useState<{ key: string; token: string } | null>(null)
  const [botDraft, setBotDraft] = React.useState('')
  const [showBotDraft, setShowBotDraft] = React.useState(false)
  const [savingBot, setSavingBot] = React.useState(false)
  const [shortShare, setShortShare] = React.useState<{ key: string; url: string } | null>(null)
  const [publishingShort, setPublishingShort] = React.useState(false)
  const [showQr, setShowQr] = React.useState(false)
  const [qrState, setQrState] = React.useState<{ url: string; svg: string } | null>(null)

  const defaultTitle = defaultShareBundleTitle(selectedItems)
  const effectiveTitle =
    titleDraft && titleDraft.key === selectionKey ? titleDraft.value : defaultTitle

  const isSavedMessages = storageTarget?.kind === 'saved' || storageTarget?.peerId === 'me'
  const chatId = storageTarget && storageTarget.peerId !== 'me' ? String(storageTarget.peerId) : null

  const dataUri =
    dataUriState && singleItem && dataUriState.itemId === singleItem.id ? dataUriState.uri : null

  const sharedFileIds = React.useMemo(() => sharedFiles.map((f) => f.id), [sharedFiles])
  const scopeKey = `${botToken}|${chatId ?? ''}|${sharedFileIds.join(',')}`

  // Links carry a token that opens only the selected files, never the rest of the channel.
  const syncRelayAndScope = React.useCallback(
    async (tokenOverride?: string) => {
      const targetToken = (tokenOverride ?? botToken).trim()
      const status = await checkHostingRelayHealth(hostingRelayUrl, targetToken, chatId)
      let scoped: { key: string; token: string } | null = null
      if (
        !status.serverConfigured &&
        status.hasSealSecret &&
        targetToken &&
        chatId &&
        sharedFileIds.length > 0
      ) {
        try {
          const [token] = await mintScopedShareTokens({
            botToken: targetToken,
            chatId,
            scopes: [sharedFileIds],
            baseUrl: hostingRelayUrl,
          })
          if (token) {
            scoped = { key: `${targetToken}|${chatId}|${sharedFileIds.join(',')}`, token }
          }
        } catch {
          scoped = null
        }
      }
      return { status, scoped }
    },
    [botToken, chatId, hostingRelayUrl, sharedFileIds],
  )

  const runHealthCheck = React.useCallback(async () => {
    setCheckingHealth(true)
    try {
      const { status, scoped } = await syncRelayAndScope()
      setHealth(status)
      setScopedShare(scoped)
    } finally {
      setCheckingHealth(false)
    }
  }, [syncRelayAndScope])

  React.useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    void syncRelayAndScope().then(({ status, scoped }) => {
      if (cancelled) return
      setHealth(status)
      setScopedShare(scoped)
    })
    return () => {
      cancelled = true
    }
  }, [isOpen, syncRelayAndScope])

  const customRelay =
    hostingRelayUrl.trim() && /^https?:\/\//i.test(hostingRelayUrl.trim())
      ? normalizeHostingOrigin(hostingRelayUrl)
      : undefined
  const activeSealedToken =
    !health?.serverConfigured && botToken && scopedShare?.key === scopeKey
      ? scopedShare.token
      : undefined
  const sealSecretMissing = Boolean(
    health?.reachable && !health.serverConfigured && !health.hasSealSecret && botToken,
  )

  const publicBundle = React.useMemo(() => {
    if (!chatId || sharedFiles.length === 0) return null
    return {
      v: 1 as const,
      t: effectiveTitle.trim() || defaultTitle,
      c: chatId,
      ...(activeSealedToken ? { bt: activeSealedToken } : {}),
      ...(customRelay ? { r: customRelay } : {}),
      d: shareCreatedAt,
      f: sharedFiles,
    }
  }, [activeSealedToken, chatId, customRelay, defaultTitle, effectiveTitle, shareCreatedAt, sharedFiles])

  const publicShare = React.useMemo(() => {
    if (!publicBundle) return null
    return buildPublicShareUrl({
      bundle: publicBundle,
      baseUrl: hostingRelayUrl,
    })
  }, [hostingRelayUrl, publicBundle])

  const shortKey = `${selectionKey}:${effectiveTitle}:${activeSealedToken ?? ''}`
  const activeShortUrl = shortShare && shortShare.key === shortKey ? shortShare.url : null
  const activeShareUrl = activeShortUrl ?? publicShare?.url ?? ''
  const qrSvg = qrState && qrState.url === activeShareUrl ? qrState.svg : ''

  React.useEffect(() => {
    if (!showQr || !activeShareUrl) return
    let active = true
    void QRCode.toString(activeShareUrl, {
      type: 'svg',
      margin: 2,
      width: 176,
      color: { dark: '#09090b', light: '#ffffff' },
    })
      .then((svg) => {
        if (active) setQrState({ url: activeShareUrl, svg })
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [activeShareUrl, showQr])

  const singleLinks = singleItem
    ? buildHostingLinks({
        item: singleItem,
        target: storageTarget,
        baseUrl: hostingRelayUrl,
        sealedBotToken: activeSealedToken,
      })
    : null

  const cdnReady = Boolean(
    chatId && !isSavedMessages && (health?.serverConfigured || (health?.reachable && activeSealedToken)),
  )

  const isImage = singleItem?.category === 'image'
  const isVideo = singleItem?.category === 'video'
  const isAudio = singleItem?.category === 'audio'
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
    if (!singleItem?.messageId) return
    if (singleItem.sizeBytes > INLINE_DATA_URI_MAX_BYTES) {
      toast.error('Inline image embeds work for files up to 2 MB.')
      return
    }
    setGeneratingUri(true)
    try {
      const bytes = await downloadDriveItemBytes({ messageId: singleItem.messageId })
      const uri = await bytesToDataUri(bytes, singleItem.mimeType)
      setDataUriState({ itemId: singleItem.id, uri })
      toast.success('Inline embed ready to copy')
    } catch {
      toast.error('Unable to download file bytes from Telegram.')
    } finally {
      setGeneratingUri(false)
    }
  }

  const closeDialog = () => {
    setTitleDraft(null)
    setBotDraft('')
    setShortShare(null)
    setShowQr(false)
    setHostItemIds([])
  }

  const handlePublishShortLink = async () => {
    if (!storageTarget || !publicBundle || !chatId) return
    setPublishingShort(true)
    try {
      // The post itself never stores a token; the link gets one scoped to this post only.
      const { v, t, c, r, d, f } = publicBundle
      const msgId = await publishShareBundleToChannel(storageTarget, {
        v,
        t,
        c,
        ...(r ? { r } : {}),
        d,
        f,
      })
      let pointerToken: string | undefined
      if (activeSealedToken) {
        const [token] = await mintScopedShareTokens({
          botToken,
          chatId,
          scopes: [[msgId]],
          baseUrl: hostingRelayUrl,
        })
        pointerToken = token
      }
      const built = buildShortShareUrl({
        pointer: {
          c: chatId,
          m: msgId,
          ...(pointerToken ? { bt: pointerToken } : {}),
          ...(customRelay ? { r: customRelay } : {}),
        },
        baseUrl: hostingRelayUrl,
      })
      setShortShare({ key: shortKey, url: built.url })
      toast.success('Short GoFile link created & saved in channel')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create short share link.')
    } finally {
      setPublishingShort(false)
    }
  }

  const handleSaveInlineBotToken = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = botDraft.trim()
    if (!/^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(clean)) {
      toast.error('Enter a valid Bot Token from @BotFather.')
      return
    }
    setSavingBot(true)
    try {
      const res = await verifyAndSealBotToken({
        botToken: clean,
        checkChatId: chatId,
        baseUrl: hostingRelayUrl,
      })
      await setBotToken(clean, res.bot.username ?? res.bot.firstName)
      setBotDraft('')
      const { status, scoped } = await syncRelayAndScope(clean)
      setHealth(status)
      setScopedShare(scoped)
      if (res.canAccessChat === false) {
        toast.warning(
          `Saved @${res.bot.username ?? res.bot.firstName} to your account — add it as Administrator in "${storageTarget?.title}" next.`,
        )
      } else {
        toast.success(
          `Bot @${res.bot.username ?? res.bot.firstName} verified & saved forever to your account`,
        )
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to verify Bot Token.')
    } finally {
      setSavingBot(false)
    }
  }

  const safeNameAttr = singleItem?.name.replace(/"/g, '&quot;') ?? 'file'

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        {isOpen && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Share2 className="h-3.5 w-3.5" />
                </span>
                {sharedFiles.length > 1
                  ? 'Share Public File Bundle'
                  : 'Share & Hosting Links'}
              </DialogTitle>
              <DialogDescription>
                {sharedFiles.length > 1
                  ? 'Generate one public share page listing all selected files with total size, previews, and batch ZIP download.'
                  : 'Share a dedicated GoFile-style transfer page, direct media src URL, or zero-redirect download link.'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {/* Bundle / File Header */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-subtle/70 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  {singleItem ? (
                    <FileIcon category={singleItem.category} size="md" />
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-foreground">
                      <FolderArchive className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-foreground">
                      {effectiveTitle || defaultTitle}
                    </p>
                    <p className="text-[11.5px] text-muted-foreground">
                      {singleItem
                        ? formatCategoryLabel(singleItem.category, singleItem.extension)
                        : `${sharedFiles.length} ${sharedFiles.length === 1 ? 'file' : 'files'} included`}{' '}
                      ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatBytes(totalSharedBytes)}
                      </span>
                    </p>
                  </div>
                </div>

                {cdnReady ? (
                  <Badge className="shrink-0 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/12 dark:text-emerald-300">
                    Public CDN Ready
                  </Badge>
                ) : (
                  <Badge variant="outline" className="shrink-0 text-muted-foreground">
                    {isSavedMessages ? 'Channel Needed' : 'Relay Needed'}
                  </Badge>
                )}
              </div>

              {sharedFiles.length === 0 ? (
                <div className="rounded-xl border border-border bg-surface-subtle/60 p-4 text-[12.5px] text-muted-foreground">
                  The selected folder has no uploaded files yet. Upload at least one file before
                  creating a share link.
                </div>
              ) : (
                <>
                  {/* Bot missing Admin access warning on active Channel/Group */}
                  {cdnReady && health?.canAccessChat === false && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[12px] text-amber-800 dark:text-amber-300">
                      <div className="flex min-w-0 items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <p>
                          {health.botUsername ? `@${health.botUsername}` : 'Your Bot'} cannot read{' '}
                          <strong className="font-medium">{storageTarget?.title}</strong> yet:{' '}
                          {health.chatAccessError ?? 'Add it as Administrator of that chat.'}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={checkingHealth}
                        onClick={() => void runHealthCheck()}
                        className="h-7 shrink-0 text-[11px]"
                      >
                        <RefreshCw className={cn('h-3 w-3', checkingHealth && 'animate-spin')} />
                        Re-check
                      </Button>
                    </div>
                  )}

                  {/* Public GoFile-Style Multi-File Share Page Card */}
                  {publicShare && !isSavedMessages && (
                    <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/[0.04] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Globe className="h-4 w-4 text-primary" />
                          <div>
                            <p className="text-[12.5px] font-semibold text-foreground">
                              Public Share Page ({sharedFiles.length}{' '}
                              {sharedFiles.length === 1 ? 'file' : 'files'} ·{' '}
                              {formatBytes(totalSharedBytes)})
                            </p>
                            <p className="text-[11.5px] text-muted-foreground">
                              Anyone with this link can view file info, preview media, and download
                              all files without logging into Telegram.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="share-bundle-title"
                          className="block text-[11px] font-medium text-muted-foreground"
                        >
                          Share page title
                        </label>
                        <Input
                          id="share-bundle-title"
                          value={effectiveTitle}
                          onChange={(e) =>
                            setTitleDraft({ key: selectionKey, value: e.target.value })
                          }
                          placeholder="Bundle title shown to visitors"
                          className="h-8 bg-background text-[12.5px]"
                        />
                      </div>

                      <LinkCopyCard
                        primary
                        label={activeShortUrl ? 'Short Share Page URL' : 'Share Page URL'}
                        value={activeShareUrl}
                        actions={
                          <>
                            <Button type="button" variant="outline" size="sm" asChild>
                              <a href={activeShareUrl} target="_blank" rel="noreferrer">
                                <ExternalLink className="h-3 w-3" />
                                Preview Share Page
                              </a>
                            </Button>

                            {cdnReady && storageTarget?.canPost && !activeShortUrl && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={publishingShort}
                                onClick={() => void handlePublishShortLink()}
                              >
                                {publishingShort ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Link2 className="h-3 w-3" />
                                )}
                                Shorten link
                              </Button>
                            )}

                            <Button
                              type="button"
                              variant={showQr ? 'secondary' : 'outline'}
                              size="sm"
                              onClick={() => setShowQr((s) => !s)}
                            >
                              <QrCode className="h-3 w-3" />
                              QR Code
                            </Button>

                            {sharedFiles.length > 1 && cdnReady && publicBundle && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  const allUrls = sharedFiles
                                    .map((f) => buildSharedFileCdnUrl(publicBundle, f, true))
                                    .join('\n')
                                  void copySnippet('all direct links', allUrls)
                                }}
                              >
                                <Copy className="h-3 w-3" />
                                Copy all {sharedFiles.length} CDN URLs
                              </Button>
                            )}
                          </>
                        }
                      />

                      {activeShortUrl && (
                        <p className="text-[11px] text-muted-foreground">
                          Short link backed by <code className="font-mono">#fylune_share_v1</code>{' '}
                          in your channel. Manage or revoke it anytime in{' '}
                          <span className="font-medium text-foreground">
                            Settings &rarr; Public Hosting
                          </span>
                          .
                        </p>
                      )}

                      {showQr && qrSvg && (
                        <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-background p-3 text-center">
                          <div
                            className="overflow-hidden rounded-md border border-border bg-white p-1.5 [&_svg]:block [&_svg]:h-36 [&_svg]:w-36"
                            dangerouslySetInnerHTML={{ __html: qrSvg }}
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Scan with your phone camera to open this share bundle directly
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Included files compact list when sharing multiple files or folders */}
                  {sharedFiles.length > 1 && (
                    <div className="overflow-hidden rounded-xl border border-border bg-background">
                      <div className="flex items-center justify-between border-b border-border-subtle bg-surface-subtle/60 px-3 py-2 text-[11.5px] font-medium text-muted-foreground">
                        <span>Included files ({sharedFiles.length})</span>
                        <span className="font-mono tabular-nums">
                          Total {formatBytes(totalSharedBytes)}
                        </span>
                      </div>
                      <div className="max-h-36 divide-y divide-border-subtle overflow-y-auto">
                        {sharedFiles.map((file, idx) => (
                          <div
                            key={`${file.id}-${idx}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <FileIcon
                                category={inferFileCategory(file.n, file.m)}
                                size="sm"
                              />
                              <span className="truncate font-medium text-foreground">
                                {file.p ? `${file.p}/${file.n}` : file.n}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                              {formatBytes(file.s)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Single-File Direct CDN & Client Links */}
                  {singleItem && singleLinks && (
                    <>
                      {!isEmbeddableMedia && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-subtle/60 px-3.5 py-2.5 text-[12px] text-muted-foreground">
                          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                          <p>
                            Browsers only render images, videos, and audio inside{' '}
                            <code className="font-mono text-foreground">src="..."</code> tags. Use
                            the direct download link below or the Public Share Page link above.
                          </p>
                        </div>
                      )}

                      {cdnReady && singleLinks.rawInlineUrl && singleLinks.rawDownloadUrl && (
                        <>
                          {isEmbeddableMedia && (
                            <LinkCopyCard
                              label={
                                isImage
                                  ? 'Image src Link (Shows directly in <img>)'
                                  : isVideo
                                    ? 'Video src Stream Link (Plays in <video>)'
                                    : 'Audio src Stream Link (Plays in <audio>)'
                              }
                              hint="Embed this URL directly in HTML src attributes with zero redirects."
                              value={singleLinks.rawInlineUrl}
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
                                            `<img src="${singleLinks.rawInlineUrl}" alt="${safeNameAttr}" />`,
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
                                            `![${singleItem.name}](${singleLinks.rawInlineUrl})`,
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
                                          `<video src="${singleLinks.rawInlineUrl}" controls playsinline></video>`,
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
                                          `<audio src="${singleLinks.rawInlineUrl}" controls></audio>`,
                                        )
                                      }
                                    >
                                      <Code2 className="h-3 w-3" />
                                      Copy &lt;audio&gt;
                                    </Button>
                                  )}

                                  <Button type="button" variant="ghost" size="sm" asChild>
                                    <a
                                      href={singleLinks.rawInlineUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                      Open raw
                                    </a>
                                  </Button>
                                </>
                              }
                            />
                          )}

                          <LinkCopyCard
                            label="Direct Background Download URL"
                            hint="Triggers immediate download with no page redirect."
                            value={singleLinks.rawDownloadUrl}
                            actions={
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  void copySnippet(
                                    'Download button HTML',
                                    `<a href="${singleLinks.rawDownloadUrl}" download="${safeNameAttr}"><button type="button">Download</button></a>`,
                                  )
                                }
                              >
                                <Download className="h-3 w-3" />
                                Copy Download HTML
                              </Button>
                            }
                          />
                        </>
                      )}

                      <LinkCopyCard
                        label="Signed-In Fylune Drive Link"
                        hint="Opens inside your personal signed-in Fylune workspace."
                        value={singleLinks.appOpenUrl}
                        actions={
                          singleLinks.telegramLink ? (
                            <Button type="button" variant="outline" size="sm" asChild>
                              <a href={singleLinks.telegramLink} target="_blank" rel="noreferrer">
                                <ExternalLink className="h-3 w-3" />
                                Open in Telegram
                              </a>
                            </Button>
                          ) : undefined
                        }
                      />

                      {isImage &&
                        singleItem.messageId &&
                        singleItem.sizeBytes <= INLINE_DATA_URI_MAX_BYTES && (
                          <div className="space-y-2.5 rounded-xl border border-border bg-background p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                                <div>
                                  <p className="text-[12.5px] font-medium text-foreground">
                                    Zero-Server Image Embed
                                  </p>
                                  <p className="text-[11.5px] text-muted-foreground">
                                    Inline <code className="font-mono">data:</code> URL with no
                                    relay needed.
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
                    </>
                  )}

                  {!cdnReady && sealSecretMissing && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[12px] text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <p>
                        Public links are off on this server because{' '}
                        <code className="font-mono">TELEGRAM_SEAL_SECRET</code> is not set. Without
                        it, links would expose your Bot Token. Ask the server owner to set it.
                      </p>
                    </div>
                  )}

                  {/* Setup Instructions when CDN relay isn't active */}
                  {!cdnReady && (
                    <div className="rounded-xl border border-border bg-surface-subtle/50">
                      <button
                        type="button"
                        onClick={() => setShowRelayHelp((prev) => !prev)}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[12px] font-medium text-foreground transition-colors hover:bg-accent/50 cursor-pointer"
                      >
                        <span>
                          Enable Public Share Pages &amp; Direct CDN Streaming
                        </span>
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
                              Create a Telegram bot with{' '}
                              <strong className="text-foreground">@BotFather</strong> and copy its
                              token.
                            </li>
                            <li>
                              {isSavedMessages ? (
                                <>
                                  Switch storage from{' '}
                                  <strong className="text-foreground">Saved Messages</strong> to a{' '}
                                  <strong className="text-foreground">Channel or Group</strong> and
                                  add the bot as Administrator (bots cannot access Saved Messages).
                                </>
                              ) : (
                                <>
                                  Add that bot as{' '}
                                  <strong className="text-foreground">Administrator</strong> in{' '}
                                  <strong className="text-foreground">{storageTarget?.title}</strong>.
                                </>
                              )}
                            </li>
                            <li>
                              Paste your Bot Token below to save it forever to your Telegram account
                              (no Vercel env edit required), or optionally set{' '}
                              <code className="font-mono text-foreground">TELEGRAM_BOT_TOKEN</code>{' '}
                              on your server.
                            </li>
                          </ol>

                          {!isSavedMessages && !botToken && (
                            <form
                              onSubmit={(e) => void handleSaveInlineBotToken(e)}
                              className="flex flex-col gap-2 rounded-lg border border-border bg-background p-2.5 sm:flex-row sm:items-center"
                            >
                              <div className="relative flex-1">
                                <Bot className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                  type={showBotDraft ? 'text' : 'password'}
                                  autoComplete="off"
                                  placeholder="Paste @BotFather token (saved to account)"
                                  value={botDraft}
                                  onChange={(e) => setBotDraft(e.target.value)}
                                  className="h-8 pl-8 pr-8 font-mono text-[11.5px]"
                                />
                                <button
                                  type="button"
                                  aria-label={showBotDraft ? 'Hide bot token' : 'Show bot token'}
                                  onClick={() => setShowBotDraft((s) => !s)}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                  {showBotDraft ? (
                                    <EyeOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Eye className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                              <Button
                                type="submit"
                                size="sm"
                                disabled={savingBot || !botDraft.trim()}
                                className="h-8 shrink-0"
                              >
                                {savingBot ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  'Save & Activate'
                                )}
                              </Button>
                            </form>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {isSavedMessages && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  closeDialog()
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
                                Relay not active on this host yet
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeDialog}>
                Close
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
