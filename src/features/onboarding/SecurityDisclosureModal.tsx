import type { RefObject } from 'react'
import { ShieldAlert, Database, GlobeLock, KeyRound } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface SecurityDisclosureModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Element to focus when the dialog closes; it is opened without a DialogTrigger. */
  returnFocusRef?: RefObject<HTMLElement | null>
}

export function SecurityDisclosureModal({
  open,
  onOpenChange,
  returnFocusRef,
}: SecurityDisclosureModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-xl"
        onCloseAutoFocus={(event) => {
          const opener = returnFocusRef?.current
          if (opener?.isConnected) {
            event.preventDefault()
            opener.focus()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Client Architecture, Permissions & Browser Risks</DialogTitle>
          <DialogDescription>
            Review how Fylune handles your Telegram session and the inherent security boundaries of
            browser-based storage.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-[13px] leading-relaxed text-muted-foreground">
          <div className="flex gap-3 rounded-lg border border-border-subtle bg-surface-subtle p-3">
            <GlobeLock className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
            <div>
              <p className="font-medium text-foreground">Independent, Unofficial Client</p>
              <p className="mt-0.5">
                Fylune is not affiliated with, endorsed by, or maintained by Telegram FZ-LLC.
                Authorizing creates a standard Telegram device session visible under{' '}
                <span className="font-medium text-foreground">
                  Settings → Devices
                </span>{' '}
                in your official Telegram app, where you can inspect or revoke it anytime.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-lg border border-border-subtle bg-surface-subtle p-3">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
            <div>
              <p className="font-medium text-foreground">Account Scope & Permissions</p>
              <p className="mt-0.5">
                Telegram MTProto user sessions have full access to the connected account. Fylune
                interacts only with your profile, dialog list (to pick your storage target), and
                your chosen storage chat/channel—and never transmits API credentials, verification
                codes, 2FA passwords, or session keys to any third-party server.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-lg border border-border-subtle bg-surface-subtle p-3">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
            <div>
              <p className="font-medium text-foreground">IndexedDB Persistence Limitations</p>
              <p className="mt-0.5">
                Session keys are stored locally in your browser&apos;s IndexedDB. Local
                persistence alone does <span className="font-medium text-foreground">not</span>{' '}
                guarantee encryption at rest against someone with access to your OS user profile,
                browser extensions, or any cross-site script running on the same origin.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-lg border border-border-subtle bg-surface-subtle p-3">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
            <div>
              <p className="font-medium text-foreground">Best Practices</p>
              <p className="mt-0.5">
                Prefer self-hosting on a trusted origin, enable Telegram Two-Step Verification, set
                a local Fylune passcode lock in Settings, and avoid connecting on shared or
                public computers.
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
