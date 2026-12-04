import * as React from 'react'
import { Lock } from 'lucide-react'
import { toast } from 'sonner'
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
import { useAuthStore } from '@/stores/useAuthStore'

interface SetPasscodeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  lockAfterSave?: boolean
}

export function SetPasscodeDialog({
  open,
  onOpenChange,
  lockAfterSave = false,
}: SetPasscodeDialogProps) {
  const hasPasscode = useAuthStore((s) => s.hasPasscode)
  const setPasscode = useAuthStore((s) => s.setPasscode)
  const lockApp = useAuthStore((s) => s.lockApp)

  const [passcode, setPasscodeValue] = React.useState('')
  const [confirm, setConfirm] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setPasscodeValue('')
      setConfirm('')
      setError(null)
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (passcode.length < 4) {
      setError('Passcode must be at least 4 characters.')
      return
    }
    if (passcode !== confirm) {
      setError('Passcodes do not match.')
      return
    }

    setSaving(true)
    try {
      await setPasscode(passcode)
      handleOpenChange(false)
      if (lockAfterSave) {
        await lockApp()
      } else {
        toast.success(hasPasscode ? 'Local lock passcode updated' : 'Local lock passcode enabled')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save passcode.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground">
            <Lock className="h-4 w-4" />
          </div>
          <DialogTitle>
            {hasPasscode ? 'Change local passcode' : 'Set a local lock passcode'}
          </DialogTitle>
          <DialogDescription>
            Protects the Fylune interface on this browser using PBKDF2-SHA256 verification. Note
            that this locks the UI screen and does not encrypt raw IndexedDB storage.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="new-lock-passcode" className="block text-[12px] font-medium text-foreground">
              Passcode
            </label>
            <Input
              id="new-lock-passcode"
              type="password"
              autoFocus
              autoComplete="new-password"
              placeholder="Minimum 4 characters"
              value={passcode}
              onChange={(e) => setPasscodeValue(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirm-lock-passcode" className="block text-[12px] font-medium text-foreground">
              Confirm passcode
            </label>
            <Input
              id="confirm-lock-passcode"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter passcode"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-[12px] font-medium text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {lockAfterSave ? 'Save & Lock' : 'Save passcode'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
