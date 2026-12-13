import * as React from 'react'
import {
  CheckCircle2,
  Database,
  ExternalLink,
  HardDrive,
  Info,
  Moon,
  Phone,
  QrCode,
  Shield,
  Sun,
  Terminal,
} from 'lucide-react'
import { motion } from 'motion/react'
import { useTheme } from '@/app/useTheme'
import { BrandLogo } from '@/components/BrandLogo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { ApiCredentialsPanel } from './ApiCredentialsPanel'
import { PhoneAuthFlow } from './PhoneAuthFlow'
import { QrAuthFlow } from './QrAuthFlow'
import { SecurityDisclosureModal } from './SecurityDisclosureModal'

type AuthMethod = 'qr' | 'phone'

const HERO_ITEMS = [
  {
    icon: HardDrive,
    title: 'Direct Browser-to-Telegram MTProto',
    body: 'Credentials, verification codes, and 2FA passwords stay inside your browser and communicate directly with Telegram data centers.',
  },
  {
    icon: Database,
    title: 'Local IndexedDB Session Control',
    body: 'Session keys persist locally in IndexedDB and are never exported or sent to third parties. Local storage alone does not guarantee encryption at rest; use on trusted machines.',
  },
  {
    icon: Shield,
    title: 'Revocable Anytime',
    body: 'Authorizing creates a standard session under Telegram Settings → Devices. You can lock the app locally or revoke the session whenever you want.',
  },
  {
    icon: Terminal,
    title: 'Built for Local & Self-Hosted Runs',
    body: 'Pre-fill credentials via .env.local (VITE_TELEGRAM_API_ID / VITE_TELEGRAM_API_HASH) or enter them directly on the right.',
  },
] as const

export function OnboardingView() {
  const { resolvedTheme, setTheme } = useTheme()
  const credentials = useAuthStore((s) => s.credentials)
  const bootMessage = useAuthStore((s) => s.bootMessage)
  const saveCredentials = useAuthStore((s) => s.saveCredentials)
  const completeLogin = useAuthStore((s) => s.completeLogin)

  const [acceptedDisclosure, setAcceptedDisclosure] = React.useState(false)
  const [disclosureOpen, setDisclosureOpen] = React.useState(false)
  const disclosureOpenerRef = React.useRef<HTMLElement | null>(null)
  const openDisclosure = (event: React.MouseEvent<HTMLElement>) => {
    disclosureOpenerRef.current = event.currentTarget
    setDisclosureOpen(true)
  }
  const [authMethod, setAuthMethod] = React.useState<AuthMethod>('qr')

  const capabilities = React.useMemo(() => {
    const hasWasm = typeof WebAssembly === 'object'
    const hasIdb = typeof indexedDB !== 'undefined'
    const hasCrypto = typeof crypto !== 'undefined' && typeof crypto.subtle !== 'undefined'
    return [
      { label: 'WebAssembly', ok: hasWasm },
      { label: 'IndexedDB', ok: hasIdb },
      { label: 'WebCrypto', ok: hasCrypto },
    ]
  }, [])

  return (
    <div className="relative flex min-h-screen flex-col bg-surface-subtle text-foreground">
      {/* Subtle architectural dot-matrix backdrop */}
      <div
        aria-hidden="true"
        className="bg-dot-matrix pointer-events-none fixed inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_80%)]"
      />

      {/* Compact app header */}
      <header className="relative z-10 border-b border-border-subtle bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1060px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandLogo />
            <Badge variant="outline" className="hidden sm:inline-flex">
              Open Source · MIT
            </Badge>
            <Badge variant="secondary" className="hidden md:inline-flex">
              Unofficial MTProto Client
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Security and permissions disclosure"
              onClick={openDisclosure}
              className="text-muted-foreground"
            >
              <Info className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Security &amp; Permissions</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle color theme"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* Main app onboarding surface */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1060px] flex-1 items-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="grid w-full items-start gap-8 lg:grid-cols-[1fr_448px] lg:gap-12">
          {/* Left developer & security context */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6 pt-1"
          >
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-md border border-border-subtle bg-background px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground shadow-2xs">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Local Browser Client · MTProto Drive
              </div>

              <h1 className="max-w-lg text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-[32px] sm:leading-[1.15]">
                Personal cloud storage powered directly by your Telegram account.
              </h1>

              <p className="max-w-lg text-[14px] leading-relaxed text-muted-foreground">
                Fylune is an independent, open-source, unofficial Telegram client running locally in
                your browser over MTProto WebSockets—with zero backend servers, databases, or
                telemetry.
              </p>
            </div>

            {bootMessage && (
              <div
                role="status"
                className="max-w-lg rounded-lg border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-[12.5px] text-amber-800 dark:text-amber-300"
              >
                {bootMessage}
              </div>
            )}

            {/* Live local browser capability strip */}
            <div className="flex max-w-lg flex-wrap items-center gap-2">
              {capabilities.map((cap) => (
                <span
                  key={cap.label}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-background/90 px-2 py-1 font-mono text-[11px] text-muted-foreground"
                >
                  <CheckCircle2
                    className={cn(
                      'h-3 w-3',
                      cap.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive',
                    )}
                  />
                  {cap.label}
                </span>
              ))}
            </div>

            <Separator className="max-w-lg" />

            <div className="max-w-lg space-y-3.5">
              {HERO_ITEMS.map((item, idx) => {
                const Icon = item.icon
                return (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: 0.06 + idx * 0.05,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="group flex items-start gap-3 rounded-lg p-1.5 -mx-1.5 transition-colors hover:bg-background/60"
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors group-hover:border-foreground/25 group-hover:text-foreground">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <h2 className="text-[13px] font-medium text-foreground">{item.title}</h2>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>
                    </div>
                  </motion.div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-[12px] text-muted-foreground">
              <button
                type="button"
                onClick={openDisclosure}
                className="min-h-6 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground cursor-pointer"
              >
                Permissions &amp; browser risk notice
              </button>
              <span aria-hidden="true">·</span>
              <a
                href="https://my.telegram.org/apps"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-6 items-center gap-1 transition-colors hover:text-foreground"
              >
                my.telegram.org
                <ExternalLink className="h-3 w-3" />
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="https://github.com/Ansh-Vortex/fylune"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-6 items-center gap-1 transition-colors hover:text-foreground"
              >
                GitHub
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </motion.div>

          {/* Right authorization surface */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Connect Telegram account"
            className="rounded-xl border border-border bg-background p-5 shadow-sm sm:p-6"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-foreground">
                  Connect your Telegram account
                </h2>
                <p className="text-[12.5px] text-muted-foreground">
                  Configure your API credentials and choose how to authorize.
                </p>
              </div>
              <Badge variant="outline" className="shrink-0 font-mono text-[10.5px]">
                MTProto
              </Badge>
            </div>

            <div className="space-y-4">
              <ApiCredentialsPanel credentials={credentials} onSave={saveCredentials} />

              <label className="flex items-start gap-2.5 rounded-lg border border-border-subtle bg-surface-subtle/60 p-3 text-[12px] leading-relaxed text-muted-foreground transition-colors hover:border-border cursor-pointer">
                <Checkbox
                  checked={acceptedDisclosure}
                  onCheckedChange={(checked) => setAcceptedDisclosure(checked === true)}
                  className="mt-0.5"
                />
                <span>
                  I understand Fylune is an{' '}
                  <span className="font-medium text-foreground">unofficial Telegram client</span>{' '}
                  storing session keys locally in IndexedDB, and I accept the{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault()
                      openDisclosure(e)
                    }}
                    className="font-medium text-foreground underline underline-offset-2 cursor-pointer"
                  >
                    permission &amp; browser security limitations
                  </button>
                  .
                </span>
              </label>

              {!credentials && (
                <p className="text-[12px] text-muted-foreground">
                  Save your Telegram API ID and Hash above to unlock authorization.
                </p>
              )}

              {/* Animated segmented auth method selector */}
              <Tabs value={authMethod} onValueChange={(value) => setAuthMethod(value as AuthMethod)}>
                <TabsList
                  aria-label="Authorization method"
                  className="grid h-auto w-full grid-cols-2"
                >
                  {(
                    [
                      { id: 'qr', label: 'QR Code', hint: '(Preferred)', icon: QrCode },
                      { id: 'phone', label: 'Phone Number', hint: null, icon: Phone },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon
                    const active = authMethod === tab.id
                    return (
                      <TabsTrigger
                        key={tab.id}
                        value={tab.id}
                        className={cn(
                          'relative h-8 px-2 py-0 transition-colors sm:px-3 data-[state=active]:bg-transparent data-[state=active]:shadow-none',
                          !active && 'hover:text-foreground',
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="auth-method-pill"
                            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                            className="absolute inset-0 rounded-[5px] border border-border-subtle bg-background shadow-2xs"
                          />
                        )}
                        <Icon className="relative z-10 h-3.5 w-3.5" />
                        <span className="relative z-10 truncate">
                          {tab.label}
                          {tab.hint && <span className="hidden sm:inline"> {tab.hint}</span>}
                        </span>
                      </TabsTrigger>
                    )
                  })}
                </TabsList>

                <TabsContent value="qr" className="pt-5">
                  <QrAuthFlow
                    credentials={credentials}
                    hasAcceptedDisclosure={acceptedDisclosure}
                    onAuthenticated={completeLogin}
                  />
                </TabsContent>
                <TabsContent value="phone" className="pt-5">
                  <PhoneAuthFlow
                    credentials={credentials}
                    hasAcceptedDisclosure={acceptedDisclosure}
                    onAuthenticated={completeLogin}
                  />
                </TabsContent>
              </Tabs>
            </div>
          </motion.section>
        </div>
      </main>

      <SecurityDisclosureModal
        open={disclosureOpen}
        onOpenChange={setDisclosureOpen}
        returnFocusRef={disclosureOpenerRef}
      />
    </div>
  )
}
