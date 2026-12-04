import * as React from 'react'
import {
  ChevronsUpDown,
  Lock,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { SetPasscodeDialog } from '@/features/lock/SetPasscodeDialog'
import { cn, getInitials } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

interface UserProfileMenuProps {
  collapsed?: boolean
}

const CONNECTION_BADGE: Record<
  'connected' | 'connecting' | 'updating' | 'offline',
  { label: string; dotClass: string }
> = {
  connected: { label: 'Connected', dotClass: 'bg-emerald-500' },
  connecting: { label: 'Connecting', dotClass: 'bg-amber-500 animate-pulse' },
  updating: { label: 'Syncing', dotClass: 'bg-amber-500 animate-pulse' },
  offline: { label: 'Offline', dotClass: 'bg-zinc-400' },
}

export function UserProfileMenu({ collapsed = false }: UserProfileMenuProps) {
  const profile = useAuthStore((s) => s.profile)
  const connectionState = useAuthStore((s) => s.connectionState)
  const hasPasscode = useAuthStore((s) => s.hasPasscode)
  const lockApp = useAuthStore((s) => s.lockApp)
  const disconnect = useAuthStore((s) => s.disconnect)
  const refreshProfile = useAuthStore((s) => s.refreshProfile)
  const isBusy = useAuthStore((s) => s.isBusy)

  const setSection = useWorkspaceStore((s) => s.setSection)
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace)

  const [disconnectOpen, setDisconnectOpen] = React.useState(false)
  const [passcodePromptOpen, setPasscodePromptOpen] = React.useState(false)
  const [refreshing, setRefreshing] = React.useState(false)

  const conn = CONNECTION_BADGE[connectionState]
  const displayName = profile?.displayName ?? 'Telegram Account'
  const usernameLabel = profile?.username ? `@${profile.username}` : `ID ${profile?.id ?? '—'}`

  const handleLockClick = async () => {
    if (hasPasscode) {
      await lockApp()
    } else {
      window.setTimeout(() => setPasscodePromptOpen(true), 20)
    }
  }

  const handleRefreshProfile = async () => {
    setRefreshing(true)
    try {
      await refreshProfile()
      toast.success('Telegram profile refreshed')
    } catch {
      toast.error('Unable to refresh profile right now')
    } finally {
      setRefreshing(false)
    }
  }

  const handleDisconnect = async () => {
    try {
      await disconnect({ revokeRemote: true, clearCredentials: false })
      resetWorkspace()
      toast.success('Disconnected and cleared local session')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to disconnect session')
    }
  }

  const triggerButton = (
    <button
      type="button"
      aria-label="Account menu"
      className={cn(
        'flex w-full items-center gap-2.5 rounded-lg border border-transparent p-1.5 text-left transition-colors hover:border-border-subtle hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer',
        collapsed && 'justify-center px-1',
      )}
    >
      <div className="relative shrink-0">
        <Avatar src={profile?.avatarUrl} fallback={getInitials(displayName)} size="md" />
        <span
          title={conn.label}
          className={cn(
            'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface-subtle',
            conn.dotClass,
          )}
        />
      </div>

      {!collapsed && (
        <>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[12.5px] font-medium text-foreground">
                {displayName}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="truncate">{usernameLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">{conn.label}</span>
            </div>
          </div>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </>
      )}
    </button>
  )

  return (
    <>
      <DropdownMenu>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>{triggerButton}</DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right">
              {displayName} ({conn.label})
            </TooltipContent>
          </Tooltip>
        ) : (
          <DropdownMenuTrigger asChild>{triggerButton}</DropdownMenuTrigger>
        )}

        <DropdownMenuContent side="top" align="start" className="w-60">
          <DropdownMenuLabel className="font-normal">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-foreground">
                  {displayName}
                </p>
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  {usernameLabel}
                </p>
              </div>
              <Badge variant={connectionState === 'connected' ? 'success' : 'secondary'}>
                {conn.label}
              </Badge>
            </div>
            {profile?.isPremium && (
              <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3 w-3 text-foreground" />
                Telegram Premium
              </div>
            )}
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={handleRefreshProfile} disabled={refreshing}>
            <RefreshCw className={cn(refreshing && 'animate-spin')} />
            Refresh profile
          </DropdownMenuItem>

          <DropdownMenuItem onSelect={() => setSection('settings')}>
            <Settings />
            Account &amp; security settings
          </DropdownMenuItem>

          <DropdownMenuItem onSelect={handleLockClick}>
            <Lock />
            Lock application
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            destructive
            disabled={isBusy}
            onSelect={() => window.setTimeout(() => setDisconnectOpen(true), 20)}
          >
            <LogOut />
            Disconnect account
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SetPasscodeDialog
        open={passcodePromptOpen}
        onOpenChange={setPasscodePromptOpen}
        lockAfterSave
      />

      <AlertDialog open={disconnectOpen} onOpenChange={setDisconnectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect Telegram account?</AlertDialogTitle>
            <AlertDialogDescription>
              Fylune will send a logout request to Telegram to revoke this device session and
              clear your local IndexedDB session data and lock passcode. Your saved API ID and
              Hash can be edited or removed in Onboarding.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDisconnect}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Disconnect &amp; revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
