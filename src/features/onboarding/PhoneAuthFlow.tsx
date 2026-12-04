import * as React from 'react'
import { ArrowLeft, Loader2, Lock, Phone, RefreshCw } from 'lucide-react'
import { motion } from 'motion/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ApiCredentials } from '@/lib/storage/idb-vault'
import {
  resendPhoneLoginCode,
  sendPhoneLoginCode,
  verifyPhoneLoginCode,
  verifyTwoFactorPassword,
  type SentCodeInfo,
} from '@/lib/telegram/auth-service'
import { mapTelegramError } from '@/lib/telegram/errors'
import type { TelegramProfile } from '@/lib/telegram/profile-service'

interface PhoneAuthFlowProps {
  credentials: ApiCredentials | null
  hasAcceptedDisclosure: boolean
  onAuthenticated: (profile: TelegramProfile) => Promise<void>
}

type PhoneStep = 'phone' | 'code' | 'two_factor'

function describeDelivery(type: SentCodeInfo['deliveryType']): string {
  switch (type) {
    case 'app':
      return 'We sent a login code to your active Telegram app.'
    case 'sms':
      return 'We sent a verification code via SMS.'
    case 'call':
    case 'flash_call':
    case 'missed_call':
      return 'Telegram is placing a verification call to your phone.'
    case 'email':
      return 'We sent a verification code to your recovery email.'
    default:
      return 'Enter the verification code sent by Telegram.'
  }
}

export function PhoneAuthFlow({
  credentials,
  hasAcceptedDisclosure,
  onAuthenticated,
}: PhoneAuthFlowProps) {
  const [step, setStep] = React.useState<PhoneStep>('phone')
  const [phone, setPhone] = React.useState('')
  const [sentInfo, setSentInfo] = React.useState<SentCodeInfo | null>(null)
  const [code, setCode] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [passwordHint, setPasswordHint] = React.useState<string | null>(null)
  const [resendCooldown, setResendCooldown] = React.useState(0)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const abortRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const cooldownActive = resendCooldown > 0
  React.useEffect(() => {
    if (!cooldownActive) return
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownActive])

  const resetFlow = () => {
    abortRef.current?.abort()
    abortRef.current = null
    setStep('phone')
    setSentInfo(null)
    setCode('')
    setPassword('')
    setPasswordHint(null)
    setResendCooldown(0)
    setError(null)
    setLoading(false)
  }

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!credentials || !hasAcceptedDisclosure) return

    const trimmedPhone = phone.trim()
    if (!trimmedPhone) {
      setError('Enter your phone number in international format, e.g. +14155550100.')
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError(null)

    try {
      const res = await sendPhoneLoginCode(credentials, trimmedPhone, controller.signal)
      if (abortRef.current !== controller || controller.signal.aborted) return
      if (res.status === 'authenticated') {
        await onAuthenticated(res.profile)
        return
      }

      setSentInfo(res.info)
      setResendCooldown(res.info.timeoutSeconds)
      setStep('code')
    } catch (err) {
      if (abortRef.current !== controller || controller.signal.aborted) return
      const mapped = mapTelegramError(err)
      if (mapped.code !== 'ABORTED') {
        setError(mapped.message)
      }
    } finally {
      if (abortRef.current === controller) {
        setLoading(false)
      }
    }
  }

  const handleResendCode = async () => {
    if (!credentials || !sentInfo || resendCooldown > 0) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(null)
    try {
      const updated = await resendPhoneLoginCode(
        credentials,
        sentInfo.phone,
        sentInfo.phoneCodeHash,
      )
      if (abortRef.current !== controller || controller.signal.aborted) return
      setSentInfo(updated)
      setResendCooldown(updated.timeoutSeconds)
    } catch (err) {
      if (abortRef.current !== controller || controller.signal.aborted) return
      const mapped = mapTelegramError(err)
      if (mapped.code !== 'ABORTED') {
        setError(mapped.message)
      }
    } finally {
      if (abortRef.current === controller) {
        setLoading(false)
      }
    }
  }

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!credentials || !sentInfo) return

    const trimmedCode = code.trim()
    if (!trimmedCode) {
      setError('Enter the verification code you received.')
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError(null)

    try {
      const res = await verifyPhoneLoginCode(
        credentials,
        {
          phone: sentInfo.phone,
          phoneCodeHash: sentInfo.phoneCodeHash,
          code: trimmedCode,
        },
        controller.signal,
      )

      if (abortRef.current !== controller || controller.signal.aborted) return
      if (res.status === 'authenticated') {
        await onAuthenticated(res.profile)
        return
      }

      setPasswordHint(res.hint)
      setStep('two_factor')
    } catch (err) {
      if (abortRef.current !== controller || controller.signal.aborted) return
      const mapped = mapTelegramError(err)
      if (mapped.code !== 'ABORTED') {
        setError(mapped.message)
      }
    } finally {
      if (abortRef.current === controller) {
        setLoading(false)
      }
    }
  }

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!credentials || !password) return

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError(null)

    try {
      const profile = await verifyTwoFactorPassword(credentials, password, controller.signal)
      if (abortRef.current !== controller || controller.signal.aborted) return
      await onAuthenticated(profile)
    } catch (err) {
      if (abortRef.current !== controller || controller.signal.aborted) return
      const mapped = mapTelegramError(err)
      if (mapped.code !== 'ABORTED') {
        setError(mapped.message)
      }
    } finally {
      if (abortRef.current === controller) {
        setLoading(false)
      }
    }
  }

  if (step === 'two_factor') {
    return (
      <motion.form
        key="phone-2fa"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        onSubmit={handleVerifyPassword}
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
              Enter your Telegram cloud password to unlock this session.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="phone-2fa-password" className="block text-[12px] font-medium text-foreground">
            Cloud Password
          </label>
          <Input
            id="phone-2fa-password"
            type="password"
            autoFocus
            autoComplete="current-password"
            placeholder="Enter your 2FA password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {passwordHint && (
            <p className="text-[11.5px] text-muted-foreground">
              Hint: <span className="font-medium text-foreground">{passwordHint}</span>
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-[12px] font-medium text-destructive">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={resetFlow}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Start over
          </Button>
          <Button type="submit" disabled={!password || loading}>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Verify &amp; connect
          </Button>
        </div>
      </motion.form>
    )
  }

  if (step === 'code' && sentInfo) {
    return (
      <motion.form
        key="phone-code"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        onSubmit={handleVerifyCode}
        className="space-y-4 py-2"
      >
        <div>
          <p className="text-[13px] font-medium text-foreground">{sentInfo.phone}</p>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            {describeDelivery(sentInfo.deliveryType)}
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="telegram-otp-code" className="block text-[12px] font-medium text-foreground">
            Verification Code
          </label>
          <Input
            id="telegram-otp-code"
            inputMode="numeric"
            autoFocus
            autoComplete="one-time-code"
            placeholder={`${sentInfo.codeLength}-digit code`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="font-mono tracking-widest"
          />
        </div>

        {error && (
          <p role="alert" className="text-[12px] font-medium text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="ghost" size="sm" onClick={resetFlow}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Change number
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={resendCooldown > 0 || loading}
              onClick={handleResendCode}
            >
              <RefreshCw className="h-3 w-3" />
              {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend'}
            </Button>
          </div>

          <Button type="submit" disabled={!code.trim() || loading}>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Verify code
          </Button>
        </div>
      </motion.form>
    )
  }

  return (
    <form onSubmit={handleSendCode} className="space-y-4 py-2">
      <div className="rounded-lg border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
        Phone login is best suited for trusted local or self-hosted deployments. For public web
        instances, prefer QR authorization.
      </div>

      <div className="space-y-1.5">
        <label htmlFor="telegram-phone" className="block text-[12px] font-medium text-foreground">
          Phone Number (International format)
        </label>
        <div className="relative">
          <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="telegram-phone"
            type="tel"
            autoComplete="tel"
            placeholder="+1 415 555 0100"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="pl-8.5 font-mono text-[13px]"
          />
        </div>
        {credentials?.testMode && (
          <p className="text-[11.5px] text-muted-foreground">
            Test DC enabled: use a Telegram test number such as{' '}
            <code className="font-mono text-foreground">+9996621234</code> (code{' '}
            <code className="font-mono text-foreground">22222</code>).
            {phone.trim().length > 3 && !phone.replace(/\s+/g, '').startsWith('+99966') && (
              <span className="mt-1 block font-medium text-amber-600 dark:text-amber-400">
                Real phone numbers require Test DC mode to be turned OFF in Telegram API Credentials above.
              </span>
            )}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-[12px] font-medium text-destructive">
          {error}
        </p>
      )}

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={!credentials || !hasAcceptedDisclosure || loading}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        Send Verification Code
      </Button>
    </form>
  )
}
