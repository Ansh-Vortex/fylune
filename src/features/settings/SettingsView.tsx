import * as React from 'react'
import {
  ChevronsUpDown,
  Database,
  Globe,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
  Trash2,
} from 'lucide-react'
import { motion } from 'motion/react'
import { toast } from 'sonner'
import { useTheme } from '@/app/useTheme'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Avatar } from '@/components/ui/avatar'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { SetPasscodeDialog } from '@/features/lock/SetPasscodeDialog'
import {
  clearAllPersistentMediaCache,
  getMediaCacheStats,
} from '@/lib/files/media-cache'
import {
  checkHostingRelayHealth,
  type RelayHealthStatus,
} from '@/lib/files/hosting-utils'
import { formatBytes, formatExactDateTime, getInitials } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

export function SettingsView() {
  const { theme, setTheme } = useTheme()
  const profile = useAuthStore((s) => s.profile)
  const credentials = useAuthStore((s) => s.credentials)
  const sessionMeta = useAuthStore((s) => s.sessionMeta)
  const storageTarget = useAuthStore((s) => s.storageTarget)
  const hostingRelayUrl = useAuthStore((s) => s.hostingRelayUrl)
  const setHostingRelayUrl = useAuthStore((s) => s.setHostingRelayUrl)
  const connectionState = useAuthStore((s) => s.connectionState)
  const hasPasscode = useAuthStore((s) => s.hasPasscode)
  const autoLockMinutes = useAuthStore((s) => s.autoLockMinutes)
  const lockApp = useAuthStore((s) => s.lockApp)
  const clearPasscode = useAuthStore((s) => s.clearPasscode)
  const setAutoLockMinutes = useAuthStore((s) => s.setAutoLockMinutes)
  const disconnect = useAuthStore((s) => s.disconnect)
  const isBusy = useAuthStore((s) => s.isBusy)

  const viewMode = useWorkspaceStore((s) => s.viewMode)
  const setViewMode = useWorkspaceStore((s) => s.setViewMode)
  const setTargetPickerOpen = useWorkspaceStore((s) => s.setTargetPickerOpen)
  const syncDrive = useWorkspaceStore((s) => s.syncDrive)
  const isLoading = useWorkspaceStore((s) => s.isLoading)
  const items = useWorkspaceStore((s) => s.items)
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace)

  const [setPasscodeOpen, setSetPasscodeOpen] = React.useState(false)
  const [removePasscodeOpen, setRemovePasscodeOpen] = React.useState(false)
  const [currentPasscode, setCurrentPasscode] = React.useState('')
  const [removeError, setRemoveError] = React.useState<string | null>(null)
  const [relayInput, setRelayInput] = React.useState<string | null>(null)
  const [relayStatus, setRelayStatus] = React.useState<RelayHealthStatus | null>(null)
  const [testingRelay, setTestingRelay] = React.useState(false)
  const [cacheStats, setCacheStats] = React.useState<{ count: number; totalBytes: number } | null>(
    null,
  )
  const [clearingCache, setClearingCache] = React.useState(false)

  React.useEffect(() => {
    let active = true
    void getMediaCacheStats().then((stats) => {
      if (active) setCacheStats(stats)
    })
    return () => {
      active = false
    }
  }, [items.length])

  const storageBreakdown = React.useMemo(() => {
    const activeFiles = items.filter((i) => !i.trashed && i.category !== 'folder')
    const totalBytes = activeFiles.reduce((acc, i) => acc + i.sizeBytes, 0)
    const buckets: Array<{ label: string; color: string; bytes: number; count: number }> = [
      { label: 'Videos', color: 'bg-rose-500', bytes: 0, count: 0 },
      { label: 'Images', color: 'bg-indigo-500', bytes: 0, count: 0 },
      { label: 'Audio', color: 'bg-cyan-500', bytes: 0, count: 0 },
      { label: 'Archives', color: 'bg-violet-500', bytes: 0, count: 0 },
      { label: 'Documents', color: 'bg-blue-500', bytes: 0, count: 0 },
      { label: 'Code & Other', color: 'bg-teal-500', bytes: 0, count: 0 },
    ]
    for (const file of activeFiles) {
      const idx =
        file.category === 'video'
          ? 0
          : file.category === 'image'
            ? 1
            : file.category === 'audio'
              ? 2
              : file.category === 'archive'
                ? 3
                : file.category === 'document' ||
                    file.category === 'spreadsheet' ||
                    file.category === 'presentation'
                  ? 4
                  : 5
      const bucket = buckets[idx]
      if (bucket) {
        bucket.bytes += file.sizeBytes
        bucket.count += 1
      }
    }
    return {
      fileCount: activeFiles.length,
      totalBytes,
      segments: buckets.filter((b) => b.count > 0),
    }
  }, [items])

  const handleClearMediaCache = async () => {
    setClearingCache(true)
    try {
      await clearAllPersistentMediaCache()
      setCacheStats({ count: 0, totalBytes: 0 })
      toast.success('Cleared offline media cache (Telegram files & session untouched)')
    } finally {
      setClearingCache(false)
    }
  }

  const relayDraft = relayInput ?? hostingRelayUrl

  const handleSaveRelay = async (e: React.FormEvent) => {
    e.preventDefault()
    setTestingRelay(true)
    try {
      await setHostingRelayUrl(relayDraft)
      const status = await checkHostingRelayHealth(relayDraft)
      setRelayStatus(status)
      if (status.configured) {
        toast.success('Direct CDN hosting relay verified and saved')
      } else {
        toast.info('Hosting URL saved. Deploy /api/raw with TELEGRAM_BOT_TOKEN for public CDN URLs.')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to verify hosting relay URL.')
    } finally {
      setTestingRelay(false)
    }
  }

  const handleRemovePasscode = async (e: React.FormEvent) => {
    e.preventDefault()
    setRemoveError(null)
    const res = await clearPasscode(currentPasscode)
    if (!res.ok) {
      setRemoveError(res.error ?? 'Incorrect passcode')
      return
    }
    setCurrentPasscode('')
    setRemovePasscodeOpen(false)
    toast.success('Local lock passcode removed')
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-8">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-foreground">
            Settings
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Manage your Telegram storage target, connected session, local lock, and appearance.
          </p>
        </div>

        {/* Telegram Storage Target */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              Telegram Storage Target
            </h2>
            {storageTarget && (
              <Badge variant="outline" className="capitalize">
                {storageTarget.kind === 'saved' ? 'Saved Messages' : storageTarget.kind}
              </Badge>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-subtle text-foreground">
                <HardDrive className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[13.5px] font-medium text-foreground">
                  {storageTarget?.title ?? 'No storage target selected'}
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {storageTarget
                    ? `${items.length} indexed items · ${storageTarget.canDeleteMessages ? 'Full read/write/delete access' : 'Read/write access'}`
                    : 'Choose Saved Messages, a channel, a group, or any chat to store files.'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {storageTarget && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isLoading}
                  onClick={() => void syncDrive()}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  Re-sync
                </Button>
              )}
              <Button type="button" size="sm" onClick={() => setTargetPickerOpen(true)}>
                <ChevronsUpDown className="h-3.5 w-3.5" />
                {storageTarget ? 'Change target' : 'Select target'}
              </Button>
            </div>
          </div>

          {/* Storage Usage Breakdown & Offline Cache Manager */}
          <div className="divide-y divide-border-subtle rounded-xl border border-border bg-background">
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-foreground">Cloud Storage Breakdown</p>
                <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
                  {storageBreakdown.fileCount}{' '}
                  {storageBreakdown.fileCount === 1 ? 'file' : 'files'} ·{' '}
                  {formatBytes(storageBreakdown.totalBytes)}
                </span>
              </div>

              <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                {storageBreakdown.totalBytes > 0 ? (
                  storageBreakdown.segments.map((seg) => {
                    const pct = Math.max(2, (seg.bytes / storageBreakdown.totalBytes) * 100)
                    return (
                      <div
                        key={seg.label}
                        className={seg.color}
                        style={{ width: `${pct}%` }}
                        title={`${seg.label}: ${formatBytes(seg.bytes)} (${seg.count})`}
                      />
                    )
                  })
                ) : (
                  <div className="h-full w-full bg-muted" />
                )}
              </div>

              {storageBreakdown.segments.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-muted-foreground">
                  {storageBreakdown.segments.map((seg) => (
                    <span key={seg.label} className="inline-flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${seg.color}`} />
                      <span className="text-foreground">{seg.label}</span>
                      <span className="font-mono tabular-nums">{formatBytes(seg.bytes)}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[13px] font-medium text-foreground">Offline Media Cache</p>
                <p className="text-[12px] text-muted-foreground">
                  {cacheStats
                    ? `${cacheStats.count} cached ${cacheStats.count === 1 ? 'file' : 'files'} · ${formatBytes(cacheStats.totalBytes)} saved locally for instant zero-network playback.`
                    : 'Calculating local media cache usage…'}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={clearingCache || !cacheStats || cacheStats.count === 0}
                onClick={() => void handleClearMediaCache()}
                className="shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear cache
              </Button>
            </div>
          </div>
        </section>

        {/* Public Media CDN Relay */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              Public Media CDN (Optional)
            </h2>
            {relayStatus && (
              <Badge
                variant="outline"
                className={
                  relayStatus.configured
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : undefined
                }
              >
                {relayStatus.configured ? 'CDN Active' : 'App Links Only'}
              </Badge>
            )}
          </div>

          <form
            onSubmit={(e) => void handleSaveRelay(e)}
            className="space-y-3 rounded-xl border border-border bg-background p-4"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Globe className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-[13.5px] font-medium text-foreground">
                  Vercel CDN URL (Optional)
                </p>
                <p className="text-[12px] leading-relaxed text-muted-foreground">
                  Leave empty when hosted on Vercel, or enter your deployed Vercel origin here if
                  testing locally and want public{' '}
                  <code className="font-mono text-foreground">/cdn/...</code> image and video URLs.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                type="url"
                placeholder="https://your-fylune.vercel.app (optional)"
                value={relayDraft}
                onChange={(e) => setRelayInput(e.target.value)}
                className="font-mono text-[12px]"
              />
              <Button type="submit" size="sm" disabled={testingRelay} className="shrink-0">
                <RefreshCw className={`h-3.5 w-3.5 ${testingRelay ? 'animate-spin' : ''}`} />
                Save &amp; test
              </Button>
            </div>

            {relayStatus && !relayStatus.configured && (
              <p className="text-[12px] text-muted-foreground">
                {relayStatus.error ??
                  'Relay reachable, but TELEGRAM_BOT_TOKEN is not set yet in Vercel Environment Variables.'}
              </p>
            )}
          </form>
        </section>

        {/* Telegram Session Section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              Connected Telegram Account
            </h2>
            <Badge variant={connectionState === 'connected' ? 'success' : 'secondary'}>
              {connectionState}
            </Badge>
          </div>

          <div className="rounded-xl border border-border bg-background">
            <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <Avatar
                  src={profile?.avatarUrl}
                  fallback={getInitials(profile?.displayName ?? 'TG')}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[14px] font-medium text-foreground">
                      {profile?.displayName ?? 'Telegram User'}
                    </p>
                    {profile?.isPremium && <Badge variant="outline">Premium</Badge>}
                  </div>
                  <p className="truncate font-mono text-[12px] text-muted-foreground">
                    {profile?.username ? `@${profile.username}` : 'No public username'} · ID{' '}
                    {profile?.id ?? '—'}
                  </p>
                </div>
              </div>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="outline" size="sm" disabled={isBusy}>
                    <LogOut className="h-3.5 w-3.5" />
                    Revoke &amp; Disconnect
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Revoke and disconnect this session?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This logs out from Telegram servers and deletes the local MTProto session
                      from IndexedDB. Your files inside Telegram remain untouched.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={isBusy}>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      disabled={isBusy}
                      onClick={async (e) => {
                        e.preventDefault()
                        try {
                          await disconnect({ revokeRemote: true, clearCredentials: false })
                          resetWorkspace()
                          toast.success('Telegram session revoked')
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : 'Unable to disconnect session.')
                        }
                      }}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Disconnect
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>

            <Separator />

            <dl className="grid gap-3 p-4 text-[12.5px] sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">API Application ID</dt>
                <dd className="mt-0.5 font-mono text-foreground">
                  #{credentials?.apiId ?? '—'}{' '}
                  {credentials?.testMode ? '(Test DC)' : '(Production)'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Assigned Data Center</dt>
                <dd className="mt-0.5 font-mono text-foreground">
                  {profile?.dcId ? `DC ${profile.dcId}` : 'Auto-routed'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Authorized At</dt>
                <dd className="mt-0.5 tabular-nums text-foreground">
                  {sessionMeta?.connectedAt ? formatExactDateTime(sessionMeta.connectedAt) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last Session Check</dt>
                <dd className="mt-0.5 tabular-nums text-foreground">
                  {sessionMeta?.lastVerifiedAt
                    ? formatExactDateTime(sessionMeta.lastVerifiedAt)
                    : '—'}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Security & App Lock Section */}
        <section className="space-y-4">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            Application Lock &amp; Browser Security
          </h2>

          <div className="divide-y divide-border-subtle rounded-xl border border-border bg-background">
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-muted-foreground" />
                  <p className="text-[13px] font-medium text-foreground">Local Lock Passcode</p>
                  <Badge variant={hasPasscode ? 'success' : 'outline'}>
                    {hasPasscode ? 'Enabled' : 'Not set'}
                  </Badge>
                </div>
                <p className="text-[12.5px] text-muted-foreground">
                  Require a local passcode (PBKDF2-SHA256) to unlock the Fylune workspace.
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {hasPasscode && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRemovePasscodeOpen(true)}
                  >
                    Remove
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSetPasscodeOpen(true)}
                >
                  {hasPasscode ? 'Change passcode' : 'Set passcode'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (hasPasscode) {
                      void lockApp()
                    } else {
                      setSetPasscodeOpen(true)
                    }
                  }}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Lock now
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[13px] font-medium text-foreground">Auto-lock on inactivity</p>
                <p className="text-[12.5px] text-muted-foreground">
                  Automatically lock the interface after idle periods.
                </p>
              </div>

              <div className="w-40">
                <Select
                  value={String(autoLockMinutes)}
                  onValueChange={(val) => void setAutoLockMinutes(Number(val))}
                >
                  <SelectTrigger aria-label="Auto-lock timeout">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Disabled</SelectItem>
                    <SelectItem value="5">After 5 minutes</SelectItem>
                    <SelectItem value="15">After 15 minutes</SelectItem>
                    <SelectItem value="30">After 30 minutes</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex gap-3 bg-surface-subtle/60 p-4 text-[12.5px] leading-relaxed text-muted-foreground">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
              <div>
                <p className="font-medium text-foreground">Browser Session Security Limitations</p>
                <p className="mt-0.5">
                  Fylune stores your MTProto session locally in IndexedDB so refreshes stay signed
                  in without a backend. Local persistence does not protect raw IndexedDB keys from
                  compromised browser extensions, physical access to an unlocked OS account, or
                  same-origin scripts. Never expose session strings, and revoke unused sessions
                  inside Telegram Settings → Devices.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Appearance Section */}
        <section className="space-y-4">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            Appearance &amp; Workspace
          </h2>

          <div className="divide-y divide-border-subtle rounded-xl border border-border bg-background">
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[13px] font-medium text-foreground">Theme</p>
                <p className="text-[12.5px] text-muted-foreground">
                  Choose light, dark, or match your operating system.
                </p>
              </div>

              <div className="inline-flex rounded-md border border-border bg-surface-subtle p-0.5">
                {(
                  [
                    { id: 'light', label: 'Light', icon: Sun },
                    { id: 'dark', label: 'Dark', icon: Moon },
                    { id: 'system', label: 'System', icon: Monitor },
                  ] as const
                ).map((option) => {
                  const Icon = option.icon
                  const active = theme === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setTheme(option.id)}
                      className={`relative inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                        active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="settings-theme-pill"
                          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                          className="absolute inset-0 rounded-[5px] bg-background shadow-2xs"
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5" />
                      <span className="relative z-10">{option.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[13px] font-medium text-foreground">Default File Layout</p>
                <p className="text-[12.5px] text-muted-foreground">
                  Preferred layout for browsing files and folders.
                </p>
              </div>

              <div className="w-36">
                <Select
                  value={viewMode}
                  onValueChange={(val) => setViewMode(val as 'list' | 'grid')}
                >
                  <SelectTrigger aria-label="Default file layout">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="list">List table</SelectItem>
                    <SelectItem value="grid">Grid cards</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </section>

        {/* Local Data Wipe */}
        <section className="space-y-4 pb-6">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            Local Storage Reset
          </h2>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-[13px] font-medium text-foreground">
                  Wipe all local IndexedDB data
                </p>
                <p className="text-[12.5px] text-muted-foreground">
                  Revokes the Telegram session and clears stored API credentials, passcode, target
                  selection, and local preferences from this browser.
                </p>
              </div>
            </div>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive" size="sm" disabled={isBusy}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Wipe everything
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Wipe all local data?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will revoke your Telegram session, delete your MTProto IndexedDB store,
                    and clear your saved API ID/Hash and passcode. Your Telegram chat files remain
                    in Telegram.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={isBusy}>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={isBusy}
                    onClick={async (e) => {
                      e.preventDefault()
                      try {
                        await disconnect({ revokeRemote: true, clearCredentials: true })
                        resetWorkspace()
                        toast.success('All local session data wiped')
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Unable to wipe local data.')
                      }
                    }}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Wipe &amp; reset
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </section>
      </div>

      <SetPasscodeDialog open={setPasscodeOpen} onOpenChange={setSetPasscodeOpen} />

      <Dialog
        open={removePasscodeOpen}
        onOpenChange={(open) => {
          setRemovePasscodeOpen(open)
          if (!open) {
            setCurrentPasscode('')
            setRemoveError(null)
          }
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove lock passcode</DialogTitle>
            <DialogDescription>
              Enter your current local passcode to disable passcode protection.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleRemovePasscode} className="space-y-3">
            <Input
              type="password"
              autoFocus
              placeholder="Current passcode"
              value={currentPasscode}
              onChange={(e) => setCurrentPasscode(e.target.value)}
            />
            {removeError && (
              <p role="alert" className="text-[12px] font-medium text-destructive">
                {removeError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setRemovePasscodeOpen(false)
                  setCurrentPasscode('')
                  setRemoveError(null)
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={!currentPasscode}>
                Remove passcode
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
