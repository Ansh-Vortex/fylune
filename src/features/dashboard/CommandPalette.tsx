import * as React from 'react'
import {
  Clock,
  Command,
  Folder,
  HardDrive,
  Keyboard,
  LayoutGrid,
  List,
  Lock,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Star,
  Sun,
  Trash2,
} from 'lucide-react'
import { useTheme } from '@/app/useTheme'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { FileIcon } from '@/features/files/FileIcon'
import { cn, formatBytes } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onOpenShortcuts: () => void
  onRequestLockSetup: () => void
}

interface CommandAction {
  id: string
  group: 'Navigation' | 'Workspace' | 'Account' | 'Files'
  label: string
  hint?: string
  icon: React.ReactNode
  onSelect: () => void
}

export function CommandPalette({
  open,
  onOpenChange,
  onOpenShortcuts,
  onRequestLockSetup,
}: CommandPaletteProps) {
  const { resolvedTheme, setTheme } = useTheme()
  const items = useWorkspaceStore((s) => s.items)
  const setSection = useWorkspaceStore((s) => s.setSection)
  const openFolder = useWorkspaceStore((s) => s.openFolder)
  const openViewer = useWorkspaceStore((s) => s.openViewer)
  const setViewMode = useWorkspaceStore((s) => s.setViewMode)
  const toggleSidebarCollapsed = useWorkspaceStore((s) => s.toggleSidebarCollapsed)
  const syncDrive = useWorkspaceStore((s) => s.syncDrive)
  const setTargetPickerOpen = useWorkspaceStore((s) => s.setTargetPickerOpen)

  const hasPasscode = useAuthStore((s) => s.hasPasscode)
  const lockApp = useAuthStore((s) => s.lockApp)

  const [query, setQuery] = React.useState('')
  const [activeIndex, setActiveIndex] = React.useState(0)
  const itemRefs = React.useRef<Array<HTMLButtonElement | null>>([])

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setQuery('')
      setActiveIndex(0)
    }
    onOpenChange(next)
  }

  const actions = React.useMemo<CommandAction[]>(() => {
    const q = query.trim().toLowerCase()

    const baseActions: CommandAction[] = [
      {
        id: 'nav-files',
        group: 'Navigation',
        label: 'Go to My Files',
        icon: <Folder className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => setSection('files'),
      },
      {
        id: 'nav-recent',
        group: 'Navigation',
        label: 'Go to Recent',
        icon: <Clock className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => setSection('recent'),
      },
      {
        id: 'nav-starred',
        group: 'Navigation',
        label: 'Go to Starred',
        icon: <Star className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => setSection('starred'),
      },
      {
        id: 'nav-shared',
        group: 'Navigation',
        label: 'Go to Channel & Group',
        icon: <Share2 className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => setSection('shared'),
      },
      {
        id: 'nav-trash',
        group: 'Navigation',
        label: 'Go to Trash',
        icon: <Trash2 className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => setSection('trash'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        label: 'Open Settings',
        icon: <Settings className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => setSection('settings'),
      },
      {
        id: 'ws-sync',
        group: 'Workspace',
        label: 'Sync files from Telegram',
        icon: <RefreshCw className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => void syncDrive(),
      },
      {
        id: 'ws-target',
        group: 'Workspace',
        label: 'Change Telegram Storage Target',
        icon: <HardDrive className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => window.setTimeout(() => setTargetPickerOpen(true), 20),
      },
      {
        id: 'ws-list',
        group: 'Workspace',
        label: 'Switch to List View',
        icon: <List className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => setViewMode('list'),
      },
      {
        id: 'ws-grid',
        group: 'Workspace',
        label: 'Switch to Grid View',
        icon: <LayoutGrid className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => setViewMode('grid'),
      },
      {
        id: 'ws-sidebar',
        group: 'Workspace',
        label: 'Toggle Sidebar',
        hint: '⌘B',
        icon: <Command className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => toggleSidebarCollapsed(),
      },
      {
        id: 'ws-theme',
        group: 'Workspace',
        label: `Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} Theme`,
        icon:
          resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4 text-muted-foreground" />
          ) : (
            <Moon className="h-4 w-4 text-muted-foreground" />
          ),
        onSelect: () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'),
      },
      {
        id: 'ws-shortcuts',
        group: 'Workspace',
        label: 'Keyboard Shortcuts',
        hint: '?',
        icon: <Keyboard className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => window.setTimeout(() => onOpenShortcuts(), 20),
      },
      {
        id: 'acc-lock',
        group: 'Account',
        label: 'Lock Application',
        icon: <Lock className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => {
          if (hasPasscode) {
            void lockApp()
          } else {
            window.setTimeout(() => onRequestLockSetup(), 20)
          }
        },
      },
    ]

    const fileMatches: CommandAction[] = items
      .filter((item) => !item.trashed)
      .filter((item) => (q ? item.name.toLowerCase().includes(q) : false))
      .slice(0, 8)
      .map((item) => ({
        id: `file-${item.id}`,
        group: 'Files',
        label: item.name,
        hint: item.category === 'folder' ? 'Folder' : formatBytes(item.sizeBytes),
        icon: <FileIcon category={item.category} size="sm" />,
        onSelect: () => {
          if (item.category === 'folder') {
            openFolder(item.id)
          } else {
            openFolder(item.parentId)
            openViewer(item.id)
          }
        },
      }))

    const filteredBase = q
      ? baseActions.filter(
          (act) =>
            act.label.toLowerCase().includes(q) || act.group.toLowerCase().includes(q),
        )
      : baseActions

    return [...fileMatches, ...filteredBase]
  }, [
    query,
    items,
    resolvedTheme,
    hasPasscode,
    setSection,
    syncDrive,
    setTargetPickerOpen,
    setViewMode,
    toggleSidebarCollapsed,
    setTheme,
    onOpenShortcuts,
    lockApp,
    onRequestLockSetup,
    openFolder,
    openViewer,
  ])

  const clampedIndex = actions.length > 0 ? Math.min(activeIndex, actions.length - 1) : 0

  React.useEffect(() => {
    if (!open) return
    itemRefs.current[clampedIndex]?.scrollIntoView({ block: 'nearest' })
  }, [clampedIndex, open])

  const execute = (action: CommandAction | undefined) => {
    if (!action) return
    handleOpenChange(false)
    action.onSelect()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (actions.length > 0 ? (prev + 1) % actions.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) =>
        actions.length > 0 ? (prev - 1 + actions.length) % actions.length : 0,
      )
    } else if (e.key === 'Enter') {
      e.preventDefault()
      execute(actions[clampedIndex])
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent showClose={false} className="max-w-lg gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">
          Search commands, navigation sections, and your Telegram files
        </DialogDescription>

        <div className="flex items-center gap-2.5 border-b border-border-subtle px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or search your Telegram files..."
            aria-label="Command palette search"
            className="h-7 w-full bg-transparent text-[13.5px] text-foreground placeholder:text-subtle-foreground focus:outline-none"
          />
          <Kbd>Esc</Kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {actions.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-muted-foreground">
              No matching commands or files.
            </div>
          ) : (
            actions.map((action, index) => {
              const isSelected = index === clampedIndex
              return (
                <button
                  key={action.id}
                  ref={(el) => {
                    itemRefs.current[index] = el
                  }}
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => execute(action)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer',
                    isSelected ? 'bg-accent text-foreground' : 'text-foreground/85 hover:bg-accent/60',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {action.icon}
                    <span className="truncate font-medium">{action.label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[11px] text-subtle-foreground">{action.group}</span>
                    {action.hint && <Kbd>{action.hint}</Kbd>}
                  </div>
                </button>
              )
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
