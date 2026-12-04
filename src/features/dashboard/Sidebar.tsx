import {
  Bookmark,
  ChevronsUpDown,
  Clock,
  FilePlus2,
  Folder,
  FolderPlus,
  FolderUp,
  Megaphone,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Share2,
  Star,
  Trash2,
  Upload,
  Users,
} from 'lucide-react'
import { motion } from 'motion/react'
import { BrandLogo } from '@/components/BrandLogo'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { NavSection } from '@/features/files/types'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { UserProfileMenu } from './UserProfileMenu'

interface SidebarProps {
  collapsed?: boolean
  onToggleCollapse?: () => void
  showCollapseToggle?: boolean
  layoutGroupId?: string
}

const PRIMARY_NAV: Array<{
  id: NavSection
  label: string
  icon: typeof Folder
  tone: string
}> = [
  { id: 'files', label: 'My Files', icon: Folder, tone: 'text-blue-600 dark:text-blue-400' },
  { id: 'recent', label: 'Recent', icon: Clock, tone: 'text-sky-600 dark:text-sky-400' },
  { id: 'starred', label: 'Starred', icon: Star, tone: 'text-amber-500 dark:text-amber-400' },
  { id: 'shared', label: 'Channel & Group', icon: Share2, tone: 'text-emerald-600 dark:text-emerald-400' },
  { id: 'trash', label: 'Trash', icon: Trash2, tone: 'text-rose-500 dark:text-rose-400' },
]

export function Sidebar({
  collapsed = false,
  onToggleCollapse,
  showCollapseToggle = true,
  layoutGroupId = 'desktop',
}: SidebarProps) {
  const storageTarget = useAuthStore((s) => s.storageTarget)
  const activeSection = useWorkspaceStore((s) => s.activeSection)
  const setSection = useWorkspaceStore((s) => s.setSection)
  const setMobileNavOpen = useWorkspaceStore((s) => s.setMobileNavOpen)
  const setNewFolderOpen = useWorkspaceStore((s) => s.setNewFolderOpen)
  const setNewTextFileOpen = useWorkspaceStore((s) => s.setNewTextFileOpen)
  const setTargetPickerOpen = useWorkspaceStore((s) => s.setTargetPickerOpen)

  const TargetIcon =
    storageTarget?.kind === 'saved'
      ? Bookmark
      : storageTarget?.kind === 'channel'
        ? Megaphone
        : storageTarget?.kind === 'group' || storageTarget?.kind === 'supergroup'
          ? Users
          : MessageSquare

  const renderNavButton = (item: {
    id: NavSection
    label: string
    icon: typeof Folder
    tone?: string
  }) => {
    const Icon = item.icon
    const active = activeSection === item.id

    const btn = (
      <button
        key={item.id}
        type="button"
        onClick={() => setSection(item.id)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'relative flex h-8.5 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer',
          collapsed && 'justify-center px-0',
          active
            ? 'text-foreground font-semibold'
            : 'text-muted-foreground hover:bg-secondary/80 hover:text-foreground',
        )}
      >
        {active && (
          <motion.span
            layoutId={`sidebar-nav-pill-${layoutGroupId}`}
            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
            className="absolute inset-0 rounded-md border border-border bg-accent"
          />
        )}
        <Icon className={cn('relative z-10 h-4 w-4 shrink-0', item.tone)} />
        {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
      </button>
    )

    if (collapsed) {
      return (
        <Tooltip key={item.id}>
          <TooltipTrigger asChild>{btn}</TooltipTrigger>
          <TooltipContent side="right">{item.label}</TooltipContent>
        </Tooltip>
      )
    }

    return btn
  }

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        'flex h-full flex-col border-r border-border-subtle bg-surface-subtle transition-[width] duration-200 ease-out',
        collapsed ? 'w-[64px]' : 'w-[240px]',
      )}
    >
      {/* Top logo & collapse toggle */}
      <div
        className={cn(
          'flex h-12 shrink-0 items-center border-b border-border-subtle px-3',
          collapsed ? 'justify-center' : 'justify-between',
        )}
      >
        <BrandLogo collapsed={collapsed} />
        {showCollapseToggle && onToggleCollapse && !collapsed && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Collapse sidebar</TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Expand button when collapsed */}
      {showCollapseToggle && onToggleCollapse && collapsed && (
        <div className="flex justify-center pt-2.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Expand sidebar</TooltipContent>
          </Tooltip>
        </div>
      )}

      {/* New action button */}
      <div className={cn('px-3 pt-3 pb-2', collapsed && 'px-2')}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size={collapsed ? 'icon' : 'default'}
              className={cn('w-full', !collapsed && 'justify-start')}
              aria-label="Create or upload"
            >
              <Plus className="h-4 w-4" />
              {!collapsed && <span>New</span>}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuItem
              disabled={!storageTarget}
              onSelect={() => {
                setSection('files')
                setMobileNavOpen(false)
                window.setTimeout(() => document.getElementById('fylune-upload-files')?.click(), 40)
              }}
            >
              <Upload />
              Upload files
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!storageTarget}
              onSelect={() => {
                setSection('files')
                setMobileNavOpen(false)
                window.setTimeout(() => document.getElementById('fylune-upload-folder')?.click(), 40)
              }}
            >
              <FolderUp />
              Upload folder
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!storageTarget}
              onSelect={() => {
                setMobileNavOpen(false)
                window.setTimeout(() => setNewFolderOpen(true), 20)
              }}
            >
              <FolderPlus />
              New folder
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!storageTarget}
              onSelect={() => {
                setMobileNavOpen(false)
                window.setTimeout(() => setNewTextFileOpen(true), 20)
              }}
            >
              <FilePlus2 />
              New text / code file
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Navigation items */}
      <nav className={cn('flex-1 space-y-0.5 overflow-y-auto px-2.5 py-1', collapsed && 'px-2')}>
        {PRIMARY_NAV.map(renderNavButton)}

        <div className="py-2">
          <Separator />
        </div>

        {renderNavButton({
          id: 'settings',
          label: 'Settings',
          icon: Settings,
          tone: 'text-indigo-500 dark:text-indigo-400',
        })}
      </nav>

      {/* Active Storage Target Switcher */}
      {!collapsed && storageTarget && (
        <div className="mx-3 mb-2">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false)
              setTargetPickerOpen(true)
            }}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-left shadow-2xs transition-colors hover:border-primary/40 hover:bg-accent/50 cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <TargetIcon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11.5px] font-medium text-foreground">
                  {storageTarget.title}
                </p>
                <p className="flex items-center gap-1 text-[10.5px] text-subtle-foreground">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Storage connected
                </p>
              </div>
            </div>
            <ChevronsUpDown className="h-3 w-3 shrink-0 text-muted-foreground" />
          </button>
        </div>
      )}

      {/* Bottom authenticated Telegram profile */}
      <div className={cn('border-t border-border-subtle p-2', collapsed && 'px-1.5')}>
        <UserProfileMenu collapsed={collapsed} />
      </div>
    </aside>
  )
}
