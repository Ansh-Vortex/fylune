import * as React from 'react'
import { Loader2, LogOut, RefreshCw, WifiOff } from 'lucide-react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { BrandLogo } from '@/components/BrandLogo'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/toaster'
import { TooltipProvider } from '@/components/ui/tooltip'
import { LockScreen } from '@/features/lock/LockScreen'
import { OnboardingView } from '@/features/onboarding/OnboardingView'
import { extractShareTokenFromLocation } from '@/lib/files/share-bundle'
import { useAuthStore } from '@/stores/useAuthStore'
import { ErrorBoundary } from './ErrorBoundary'
import { ThemeProvider } from './ThemeProvider'

const DashboardLayout = React.lazy(() =>
  import('@/features/dashboard/DashboardLayout').then((m) => ({
    default: m.DashboardLayout,
  })),
)

const PublicShareView = React.lazy(() =>
  import('@/features/hosting/PublicShareView').then((m) => ({
    default: m.PublicShareView,
  })),
)

function BootstrappingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface-subtle">
      <BrandLogo size="lg" showWordmark={false} />
      <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span>Checking local Telegram session…</span>
      </div>
    </div>
  )
}

function OfflineRecoveryScreen() {
  const bootMessage = useAuthStore((s) => s.bootMessage)
  const bootstrap = useAuthStore((s) => s.bootstrap)
  const disconnect = useAuthStore((s) => s.disconnect)
  const isBusy = useAuthStore((s) => s.isBusy)

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-subtle px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-background p-6 text-center shadow-xs">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface-subtle text-muted-foreground">
          <WifiOff className="h-5 w-5" />
        </div>
        <h1 className="text-[16px] font-semibold tracking-[-0.015em] text-foreground">
          Unable to verify session
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          {bootMessage ??
            'A local session exists in IndexedDB, but Telegram servers could not be reached.'}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button type="button" onClick={() => void bootstrap().catch(() => undefined)}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry connection
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={() => void disconnect({ revokeRemote: false }).catch(() => undefined)}
          >
            <LogOut className="h-3.5 w-3.5" />
            Clear local session
          </Button>
        </div>
      </div>
    </div>
  )
}

function AppRouter() {
  const [shareToken, setShareToken] = React.useState<string | null>(() =>
    extractShareTokenFromLocation(),
  )
  const phase = useAuthStore((s) => s.phase)
  const bootstrap = useAuthStore((s) => s.bootstrap)

  React.useEffect(() => {
    const syncRoute = () => {
      setShareToken(extractShareTokenFromLocation())
    }
    window.addEventListener('popstate', syncRoute)
    window.addEventListener('hashchange', syncRoute)
    return () => {
      window.removeEventListener('popstate', syncRoute)
      window.removeEventListener('hashchange', syncRoute)
    }
  }, [])

  React.useEffect(() => {
    if (shareToken) return
    void bootstrap().catch(() => undefined)
  }, [bootstrap, shareToken])

  if (shareToken) {
    return (
      <React.Suspense fallback={<BootstrappingScreen />}>
        <PublicShareView
          token={shareToken}
          onExitToApp={() => {
            window.history.pushState(null, '', '/')
            setShareToken(null)
          }}
        />
      </React.Suspense>
    )
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {phase === 'bootstrapping' && (
        <motion.div
          key="bootstrapping"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <BootstrappingScreen />
        </motion.div>
      )}

      {phase === 'offline_recovery' && (
        <motion.div
          key="offline"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <OfflineRecoveryScreen />
        </motion.div>
      )}

      {phase === 'locked' && (
        <motion.div
          key="locked"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <LockScreen />
        </motion.div>
      )}

      {phase === 'authenticated' && (
        <motion.div
          key="authenticated"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="h-full"
        >
          <React.Suspense fallback={<BootstrappingScreen />}>
            <DashboardLayout />
          </React.Suspense>
        </motion.div>
      )}

      {phase === 'unauthenticated' && (
        <motion.div
          key="unauthenticated"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <OnboardingView />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <TooltipProvider delayDuration={250}>
          <ErrorBoundary fallbackTitle="Fylune encountered an unexpected error">
            <AppRouter />
          </ErrorBoundary>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </MotionConfig>
  )
}
