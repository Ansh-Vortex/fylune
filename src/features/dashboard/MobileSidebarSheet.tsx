import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { Sidebar } from './Sidebar'

export function MobileSidebarSheet() {
  const open = useWorkspaceStore((s) => s.mobileNavOpen)
  const setOpen = useWorkspaceStore((s) => s.setMobileNavOpen)

  React.useEffect(() => {
    const mql = window.matchMedia('(min-width: 768px)')
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setOpen(false)
    }
    if (mql.matches) setOpen(false)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [setOpen])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] md:hidden" />
        <DialogPrimitive.Content
          aria-label="Mobile navigation"
          className="fixed inset-y-0 left-0 z-50 flex h-full w-[240px] flex-col bg-surface-subtle shadow-xl focus:outline-none md:hidden"
        >
          <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Workspace navigation and connected Telegram account controls
          </DialogPrimitive.Description>
          <DialogPrimitive.Close
            aria-label="Close navigation"
            className="absolute right-2.5 top-2.5 z-10 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
          <Sidebar showCollapseToggle={false} layoutGroupId="mobile" />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
