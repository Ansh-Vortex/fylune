import * as React from 'react'
import QRCode from 'qrcode'
import { Loader2, Lock, QrCode, RefreshCw, ShieldCheck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ApiCredentials } from '@/lib/storage/idb-vault'
import { authenticateWithQr } from '@/lib/telegram/auth-service'
import { mapTelegramError } from '@/lib/telegram/errors'
import type { TelegramProfile } from '@/lib/telegram/profile-service'

interface QrAuthFlowProps {
  credentials: ApiCredentials | null
  hasAcceptedDisclosure: boolean
  onAuthenticated: (profile: TelegramProfile) => Promise<void>
}

type QrStep =
  | 'idle'
  | 'connecting'
  | 'displaying_qr'
  | 'scanned'
  | 'two_factor'
  | 'error'

export function QrAuthFlow({
  credentials,
  hasAcceptedDisclosure,
  onAuthenticated,
}: QrAuthFlowProps) {
  const [step, setStep] = React.useState<QrStep>('idle')
  const [qrSvg, setQrSvg] = React.useState<string>('')
  const [expiresAt, setExpiresAt] = React.useState<Date | null>(null)
  const [secondsLeft, setSecondsLeft] = React.useState<number>(0)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const [twoFactorHint, setTwoFactorHint] = React.useState<string | null>(null)
  const [twoFactorPassword, setTwoFactorPassword] = React.useState('')
  const [twoFactorError, setTwoFactorError] = React.useState<string | null>(null)
  const [isVerifyingPassword, setIsVerifyingPassword] = React.useState(false)

  const abortRef = React.useRef<AbortController | null>(null)
  const passwordResolverRef = React.useRef<((password: string) => void) | null>(null)
  const passwordRejectorRef = React.useRef<((reason?: unknown) => void) | null>(null)

  const settlePendingPassword = React.useCallback(() => {
    const reject = passwordRejectorRef.current
    passwordResolverRef.current = null
    passwordRejectorRef.current = null
    reject?.(new DOMException('Aborted', 'AbortError'))
  }, [])

  const cancelAuth = React.useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    settlePendingPassword()
    setTwoFactorPassword('')
    setTwoFactorError(null)
    setIsVerifyingPassword(false)
    setStep('idle')
    setQrSvg('')
    setExpiresAt(null)
  }, [settlePendingPassword])

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort()
      settlePendingPassword()
    }
  }, [settlePendingPassword])

  React.useEffect(() => {
    if (!expiresAt || step !== 'displaying_qr') return
    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / 1000))
      setSecondsLeft(remaining)
    }
    updateCountdown()
    const id = window.setInterval(updateCountdown, 500)
    return () => window.clearInterval(id)
  }, [expiresAt, step])

  const startQrLogin = async () => {
    if (!credentials || !hasAcceptedDisclosure) return

    abortRef.current?.abort()
    settlePendingPassword()
    const controller = new AbortController()
    abortRef.current = controller

    setStep('connecting')
    setErrorMessage(null)
    setTwoFactorError(null)
    setTwoFactorPassword('')

    try {
      const profile = await authenticateWithQr(
        credentials,
        {
          onQrUrl: (url, expires) => {
            if (abortRef.current !== controller || controller.signal.aborted) return
            setExpiresAt(expires)
            setStep('displaying_qr')
            void QRCode.toString(url, {
              type: 'svg',
              margin: 2,
              width: 204,
              color: {
                dark: '#09090b',
                light: '#ffffff',
              },
            })
              .then((svg) => {
                if (abortRef.current === controller && !controller.signal.aborted) {
                  setQrSvg(svg)
                }
              })
              .catch(() => undefined)
          },
          onQrScanned: () => {
            if (abortRef.current !== controller || controller.signal.aborted) return
            setStep('scanned')
          },
          requestTwoFactorPassword: (hint) => {
            if (abortRef.current !== controller || controller.signal.aborted) {
              return Promise.reject(new DOMException('Aborted', 'AbortError'))
            }
            setTwoFactorHint(hint)
            setIsVerifyingPassword(false)
            setStep('two_factor')
            return new Promise<string>((resolve, reject) => {
              passwordResolverRef.current = resolve
              passwordRejectorRef.current = reject
            })
          },
          onInvalidTwoFactorPassword: () => {
            if (abortRef.current !== controller || controller.signal.aborted) return
            setIsVerifyingPassword(false)
            setTwoFactorError('Incorrect two-step verification password. Please try again.')
            setTwoFactorPassword('')
          },
        },
        controller.signal,
      )

      if (abortRef.current === controller && !controller.signal.aborted) {
        await onAuthenticated(profile)
      }
    } catch (err) {
      if (abortRef.current !== controller) return
      if (controller.signal.aborted) {
        setStep('idle')
        return
      }
      const mapped = mapTelegramError(err)
      if (mapped.code === 'ABORTED') {
        setStep('idle')
        return
      }
      setErrorMessage(mapped.message)
      setStep('error')
    }
  }

  const handleSubmitTwoFactor = (e: React.FormEvent) => {
    e.preventDefault()
    if (!twoFactorPassword || !passwordResolverRef.current) return
    setTwoFactorError(null)
    setIsVerifyingPassword(true)
    const resolve = passwordResolverRef.current
    passwordResolverRef.current = null
    passwordRejectorRef.current = null
    resolve(twoFactorPassword)
  }

  if (step === 'two_factor') {
    return (
      <motion.form
        key="qr-2fa"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        onSubmit={handleSubmitTwoFactor}
        className="space-y-4 py-2"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-[14px] font-semibold tracking-[-0.015em] text-foreground">
              Two-Step Verification
            </h4>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Your QR scan succeeded. Enter your Telegram cloud password to finish signing in.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="qr-2fa-password" className="block text-[12px] font-medium text-foreground">
            Cloud Password
          </label>
          <Input
            id="qr-2fa-password"
            type="password"
            autoFocus
            autoComplete="current-password"
            placeholder="Enter your 2FA password"
            value={twoFactorPassword}
            onChange={(e) => setTwoFactorPassword(e.target.value)}
          />
          {twoFactorHint && (
            <p className="text-[11.5px] text-muted-foreground">
              Password hint: <span className="font-medium text-foreground">{twoFactorHint}</span>
            </p>
          )}
          {twoFactorError && (
            <p role="alert" className="text-[12px] font-medium text-destructive">
              {twoFactorError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={cancelAuth}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={!twoFactorPassword || isVerifyingPassword}
          >
            {isVerifyingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Verify &amp; connect
          </Button>
        </div>
      </motion.form>
    )
  }

  if (step === 'displaying_qr' || step === 'scanned' || step === 'connecting') {
    return (
      <motion.div
        key="qr-active"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center py-3 text-center"
      >
        <div className="relative flex h-[216px] w-[216px] items-center justify-center overflow-hidden rounded-xl border border-border bg-white p-2 shadow-2xs">
          <AnimatePresence mode="wait">
            {step === 'connecting' && (
              <motion.div
                key="connecting"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-2 text-zinc-700"
              >
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-[12px] font-medium">Connecting to Telegram…</span>
              </motion.div>
            )}

            {step === 'displaying_qr' && qrSvg && (
              <motion.div
                key="qr-svg"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
                // SVG generated locally by qrcode library from tg://login token
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            )}

            {step === 'scanned' && (
              <motion.div
                key="scanned"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-2 px-4 text-zinc-900"
              >
                <ShieldCheck className="h-7 w-7 text-emerald-600" />
                <span className="text-[13px] font-medium">QR Code Scanned</span>
                <span className="text-[11.5px] text-zinc-500">
                  Finalizing authorization with Telegram…
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-4 space-y-1">
          <p className="text-[13px] font-medium text-foreground">
            {step === 'displaying_qr'
              ? 'Scan with Telegram mobile'
              : step === 'scanned'
                ? 'Confirming device session…'
                : 'Establishing MTProto transport…'}
          </p>
          <p className="max-w-xs text-[12px] text-muted-foreground">
            Open Telegram on your phone →{' '}
            <span className="font-medium text-foreground">Settings → Devices → Link Desktop Device</span>
          </p>
        </div>

        <div className="mt-4 flex items-center gap-2">
          {step === 'displaying_qr' && (
            <span className="rounded-md border border-border-subtle bg-surface-subtle px-2.5 py-1 font-mono text-[11.5px] tabular-nums text-muted-foreground">
              Refreshes in {secondsLeft}s
            </span>
          )}
          <Button type="button" variant="outline" size="sm" onClick={cancelAuth}>
            <X className="h-3.5 w-3.5" />
            Cancel
          </Button>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="space-y-4 py-2">
      <div className="rounded-lg border border-border-subtle bg-surface-subtle p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground">
            <QrCode className="h-4.5 w-4.5" />
          </div>
          <div className="space-y-1">
            <p className="text-[13px] font-medium text-foreground">
              Instant QR Authorization
            </p>
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              Recommended for browser sessions. No phone number or SMS code is entered in the web
              interface—your mobile Telegram app authorizes the session directly.
            </p>
          </div>
        </div>
      </div>

      {step === 'error' && errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-[12.5px] text-destructive"
        >
          {errorMessage}
        </div>
      )}

      <Button
        type="button"
        className="w-full"
        size="lg"
        disabled={!credentials || !hasAcceptedDisclosure}
        onClick={startQrLogin}
      >
        {step === 'error' ? (
          <>
            <RefreshCw className="h-4 w-4" />
            Retry QR Authorization
          </>
        ) : (
          <>
            <QrCode className="h-4 w-4" />
            Generate Login QR Code
          </>
        )}
      </Button>
    </div>
  )
}
