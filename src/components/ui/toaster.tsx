import { Toaster as SonnerToaster } from 'sonner'
import { useTheme } from '@/app/useTheme'

export function Toaster() {
  const { resolvedTheme } = useTheme()

  return (
    <SonnerToaster
      theme={resolvedTheme}
      position="top-right"
      offset={56}
      toastOptions={{
        classNames: {
          toast:
            'border border-border bg-popover text-popover-foreground shadow-lg rounded-lg font-sans text-[13px]',
          description: 'text-muted-foreground text-xs',
          actionButton: 'bg-primary text-primary-foreground text-xs font-medium rounded-md',
          cancelButton: 'bg-secondary text-secondary-foreground text-xs font-medium rounded-md',
        },
      }}
    />
  )
}
