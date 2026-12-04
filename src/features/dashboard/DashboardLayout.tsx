import * as React from 'react'
import { Command, Download, HardDrive, Keyboard, Loader2, Menu, Moon, Sun } from 'lucide-react'
import { toast } from 'sonner'
import { ErrorBoundary } from '@/app/ErrorBoundary'
import { useTheme } from '@/app/useTheme'
import { BrandLogo } from '@/components/BrandLogo'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { FileActionDialogs } from '@/features/files/dialogs/FileActionDialogs'
import { FileDetailsPanel } from '@/features/files/FileDetailsPanel'
import { FileWorkspace } from '@/features/files/FileWorkspace'
import { HostLinkDialog } from '@/features/hosting/HostLinkDialog'
import { SetPasscodeDialog } from '@/features/lock/SetPasscodeDialog'
import { SettingsView } from '@/features/settings/SettingsView'
import {
  StorageTargetDialog,
  StorageTargetPickerBody,
} from '@/features/storage/StorageTargetDialog'
import { TransferQueueDrawer } from '@/features/transfers/TransferQueueDrawer'
import { FileViewerModal } from '@/features/viewer/FileViewerModal'
import type { StorageTarget } from '@/lib/storage/idb-vault'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { CommandPalette } from './CommandPalette'
import { KeyboardShortcutsDialog } from './KeyboardShortcutsDialog'
import { MobileSidebarSheet } from './MobileSidebarSheet'
import { Sidebar } from './Sidebar'

function FirstTimeTargetSetup() {
  const setStorageTarget = useAuthStore((s) => s.setStorageTarget)
  const syncDrive = useWorkspaceStore((s) => s.syncDrive)

  const handleSelected = async (target: StorageTarget) => {
    await setStorageTarget(target)
    toast.success(`Connected to "${target.title}"`)
    await syncDrive(target)
  }

  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-8">
      <div className="w-full max-w-xl rounded-xl border border-border bg-background p-6 shadow-xs">
        <div className="mb-5 flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground">
            <HardDrive className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
              Choose your Telegram storage location
            </h1>
            <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
              Pick where Fylune should store and index your cloud files—Saved Messages, a private
              channel, a group, or any chat. You can switch this anytime in Settings.
            </p>
          </div>
        </div>

        <StorageTargetPickerBody onSelected={handleSelected} />
      </div>
    </div>
  )
}

export function DashboardLayout() {
  const { resolvedTheme, setTheme } = useTheme()
  const activeSection = useWorkspaceStore((s) => s.activeSection)
  const sidebarCollapsed = useWorkspaceStore((s) => s.sidebarCollapsed)
  const toggleSidebarCollapsed = useWorkspaceStore((s) => s.toggleSidebarCollapsed)
  const setMobileNavOpen = useWorkspaceStore((s) => s.setMobileNavOpen)
  const syncDrive = useWorkspaceStore((s) => s.syncDrive)

  const storageTarget = useAuthStore((s) => s.storageTarget)
  const autoLockMinutes = useAuthStore((s) => s.autoLockMinutes)
  const lockApp = useAuthStore((s) => s.lockApp)
  const items = useWorkspaceStore((s) => s.items)
  const isLoading = useWorkspaceStore((s) => s.isLoading)
  const lastSyncedAt = useWorkspaceStore((s) => s.lastSyncedAt)
  const openViewer = useWorkspaceStore((s) => s.openViewer)
  const downloadItem = useWorkspaceStore((s) => s.downloadItem)

  const [commandOpen, setCommandOpen] = React.useState(false)
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false)
  const [lockSetupOpen, setLockSetupOpen] = React.useState(false)
  const [headlessDownload, setHeadlessDownload] = React.useState<{
    fileName: string
    done: boolean
  } | null>(() => {
    const h = window.location.hash
    return /^#dl=([^&]+)$/.test(h) ? { fileName: 'Preparing download…', done: false } : null
  })
  const handledHashRef = React.useRef<string | null>(null)
  const dismissedDlRef = React.useRef(false)

  // Initial sync once a storage target is configured
  React.useEffect(() => {
    if (storageTarget) {
      void syncDrive(storageTarget)
    }
  }, [storageTarget, syncDrive])

  // Deep-link handler for Fylune direct links (#open=<itemId> / #dl=<itemId>)
  React.useEffect(() => {
    const processHash = () => {
      const rawHash = window.location.hash
      if (!rawHash || handledHashRef.current === rawHash) return

      const openMatch = /^#open=([^&]+)$/.exec(rawHash)
      const dlMatch = /^#dl=([^&]+)$/.exec(rawHash)
      if (!openMatch && !dlMatch) return

      let targetId = ''
      try {
        targetId = decodeURIComponent(openMatch?.[1] ?? dlMatch?.[1] ?? '')
      } catch {
        handledHashRef.current = rawHash
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
        setHeadlessDownload(null)
        return
      }
      if (!targetId) return

      const matched = items.find((i) => i.id === targetId)
      if (!matched) {
        if (lastSyncedAt !== null && !isLoading) {
          handledHashRef.current = rawHash
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}`,
          )
          setHeadlessDownload(null)
          toast.error('Shared file could not be found in this Telegram drive.')
        }
        return
      }

      handledHashRef.current = rawHash
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
      if (dlMatch) {
        dismissedDlRef.current = false
        setHeadlessDownload({ fileName: matched.name, done: false })
        void downloadItem(matched).then((ok) => {
          if (dismissedDlRef.current) return
          if (ok) {
            setHeadlessDownload({ fileName: matched.name, done: true })
          } else {
            setHeadlessDownload(null)
          }
        })
      } else {
        openViewer(matched.id)
      }
    }

    const timer = window.setTimeout(processHash, 0)
    window.addEventListener('hashchange', processHash)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('hashchange', processHash)
    }
  }, [downloadItem, isLoading, items, lastSyncedAt, openViewer])

  // Watchdog preventing Radix overlay pointer-events body lock from ever freezing the UI
  React.useEffect(() => {
    const checkBodyLock = () => {
      if (document.body.style.pointerEvents !== 'none') return
      const hasOpenOverlay = Boolean(
        document.querySelector(
          '[data-state="open"][role="dialog"], [data-state="open"][role="alertdialog"], [data-state="open"][role="menu"]',
        ),
      )
      if (!hasOpenOverlay) {
        document.body.style.pointerEvents = ''
      }
    }

    let timer: number | null = null
    const observer = new MutationObserver(() => {
      if (document.body.style.pointerEvents === 'none') {
        if (timer !== null) window.clearTimeout(timer)
        timer = window.setTimeout(checkBodyLock, 180)
      }
    })
    observer.observe(document.body, { attributes: true, attributeFilter: ['style'] })

    return () => {
      observer.disconnect()
      if (timer !== null) window.clearTimeout(timer)
      if (document.body.style.pointerEvents === 'none') {
        document.body.style.pointerEvents = ''
      }
    }
  }, [])

  // Global keyboard shortcuts: Ctrl/Cmd + K (Command Palette), Ctrl/Cmd + B (Sidebar), ? (Shortcuts)
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        toggleSidebarCollapsed()
      } else if (
        e.key === '?' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT' &&
        !(document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable)
      ) {
        e.preventDefault()
        setShortcutsOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleSidebarCollapsed])

  // Idle auto-lock timer when enabled in Settings
  React.useEffect(() => {
    if (autoLockMinutes <= 0) return

    let timer: number | null = null
    const timeoutMs = autoLockMinutes * 60 * 1000

    const resetTimer = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void lockApp()
      }, timeoutMs)
    }

    resetTimer()
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll']
    events.forEach((evt) =>
      window.addEventListener(evt, resetTimer, { passive: true, capture: true }),
    )

    return () => {
      if (timer !== null) window.clearTimeout(timer)
      events.forEach((evt) => window.removeEventListener(evt, resetTimer, { capture: true }))
    }
  }, [autoLockMinutes, lockApp])

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      {/* Desktop collapsible sidebar */}
      <div className="hidden h-full md:flex">
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapsed}
          layoutGroupId="desktop"
        />
      </div>

      {/* Mobile navigation drawer */}
      <MobileSidebarSheet />

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top utility bar */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-background px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div className="md:hidden">
              <BrandLogo size="sm" />
            </div>
            <span className="hidden text-[12px] text-muted-foreground md:inline">
              Local browser client · MTProto direct
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCommandOpen(true)}
              className="hidden h-7.5 gap-2 px-2.5 text-[12px] font-normal text-muted-foreground sm:inline-flex"
            >
              <Command className="h-3 w-3" />
              <span>Command</span>
              <Kbd>⌘K</Kbd>
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setShortcutsOpen(true)}
                  aria-label="Keyboard shortcuts"
                  className="hidden sm:inline-flex"
                >
                  <Keyboard className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Keyboard shortcuts (?)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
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
              </TooltipTrigger>
              <TooltipContent>
                Switch to {resolvedTheme === 'dark' ? 'light' : 'dark'} theme
              </TooltipContent>
            </Tooltip>
          </div>
        </header>

        {/* Main view + File Details Panel */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <ErrorBoundary fallbackTitle="Workspace view error">
            {activeSection === 'settings' ? (
              <SettingsView />
            ) : !storageTarget ? (
              <FirstTimeTargetSetup />
            ) : (
              <>
                <FileWorkspace />
                <FileDetailsPanel />
              </>
            )}
          </ErrorBoundary>
        </div>
      </div>

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onRequestLockSetup={() => setLockSetupOpen(true)}
      />
      <KeyboardShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <SetPasscodeDialog
        open={lockSetupOpen}
        onOpenChange={setLockSetupOpen}
        lockAfterSave
      />
      <StorageTargetDialog />
      <FileActionDialogs />
      <HostLinkDialog />
      <FileViewerModal />
      <TransferQueueDrawer />

      {headlessDownload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-popover p-6 text-center shadow-lg">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-subtle text-foreground">
              {headlessDownload.done ? (
                <Download className="h-5 w-5 text-emerald-500" />
              ) : (
                <Loader2 className="h-5 w-5 animate-spin" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-[14px] font-semibold text-foreground">
                {headlessDownload.done ? 'Download Complete' : 'Downloading File…'}
              </p>
              <p className="truncate text-[12.5px] text-muted-foreground">
                {headlessDownload.fileName}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                dismissedDlRef.current = true
                setHeadlessDownload(null)
              }}
            >
              Open Drive
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
