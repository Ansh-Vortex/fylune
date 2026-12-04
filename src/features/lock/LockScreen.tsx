import * as React from 'react'
import { Loader2, Lock, LogOut, Unlock } from 'lucide-react'
import { motion } from 'motion/react'
import { BrandLogo } from '@/components/BrandLogo'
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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getInitials } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

export function LockScreen() {
  const profile = useAuthStore((s) => s.profile)
  const hasPasscode = useAuthStore((s) => s.hasPasscode)
  const unlockApp = useAuthStore((s) => s.unlockApp)
  const disconnect = useAuthStore((s) => s.disconnect)
  const isBusy = useAuthStore((s) => s.isBusy)
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace)

  const [passcode, setPasscode] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const res = await unlockApp(hasPasscode ? passcode : undefined)
      if (!res.ok) {
        setError(res.error ?? 'Unable to unlock')
        setPasscode('')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock workspace.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-subtle px-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.985 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[360px] rounded-xl border border-border bg-background p-6 shadow-sm"
      >
        <div className="mb-5 flex items-center justify-between">
          <BrandLogo size="sm" />
          <span className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            <Lock className="h-3 w-3" />
            Locked
          </span>
        </div>

        <div className="mb-5 flex items-center gap-3 rounded-lg border border-border-subtle bg-surface-subtle p-3">
          <Avatar
            src={profile?.avatarUrl}
            fallback={getInitials(profile?.displayName ?? 'TG')}
            size="lg"
          />
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-medium text-foreground">
              {profile?.displayName ?? 'Telegram Session'}
            </p>
            <p className="truncate text-[12px] text-muted-foreground">
              {profile?.username ? `@${profile.username}` : 'Active local session'}
            </p>
          </div>
        </div>

        <form onSubmit={handleUnlock} className="space-y-3">
          {hasPasscode ? (
            <div className="space-y-1.5">
              <label htmlFor="unlock-passcode" className="block text-[12px] font-medium text-foreground">
                Enter local passcode
              </label>
              <Input
                id="unlock-passcode"
                type="password"
                autoFocus
                autoComplete="current-password"
                placeholder="Passcode"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
              />
            </div>
          ) : (
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              Workspace is locked. Resume your session or configure a passcode in Settings for
              stronger screen protection.
            </p>
          )}

          {error && (
            <p role="alert" className="text-[12px] font-medium text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={submitting || (hasPasscode && !passcode)}>
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Unlock className="h-4 w-4" />
            )}
            Unlock Fylune
          </Button>
        </form>

        <div className="mt-4 border-t border-border-subtle pt-3 text-center">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground transition-colors hover:text-destructive cursor-pointer"
              >
                <LogOut className="h-3 w-3" />
                Disconnect &amp; clear local session
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Disconnect Telegram session?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will revoke the session with Telegram and permanently wipe your local
                  IndexedDB session and passcode from this browser.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    resetWorkspace()
                    void disconnect({ revokeRemote: true })
                  }}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Disconnect &amp; wipe
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </motion.div>
    </div>
  )
}
