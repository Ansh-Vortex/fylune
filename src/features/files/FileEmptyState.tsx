import { Clock, FolderOpen, Search, Share2, Star, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { NavSection } from './types'

interface FileEmptyStateProps {
  section: NavSection
  hasActiveFilters: boolean
  searchQuery: string
  onClearFilters: () => void
  onTriggerUpload: () => void
}

export function FileEmptyState({
  section,
  hasActiveFilters,
  searchQuery,
  onClearFilters,
  onTriggerUpload,
}: FileEmptyStateProps) {
  if (hasActiveFilters) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-subtle/40 px-6 py-16 text-center">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
          <Search className="h-4.5 w-4.5" />
        </div>
        <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
          No matching items
        </h3>
        <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">
          {searchQuery
            ? `Nothing matched "${searchQuery}" under the active filter.`
            : 'No files match the selected file type filter.'}
        </p>
        <Button type="button" variant="outline" size="sm" className="mt-4" onClick={onClearFilters}>
          Clear search &amp; filters
        </Button>
      </div>
    )
  }

  const config: Record<
    Exclude<NavSection, 'settings'>,
    { icon: typeof FolderOpen; title: string; body: string; showUpload?: boolean }
  > = {
    files: {
      icon: FolderOpen,
      title: 'This folder is empty',
      body: 'Drag & drop files here or click Upload to store files directly inside your Telegram storage target.',
      showUpload: true,
    },
    recent: {
      icon: Clock,
      title: 'No recent files',
      body: 'Files uploaded or received in your connected Telegram storage target appear here.',
    },
    starred: {
      icon: Star,
      title: 'No starred items',
      body: 'Star any file or folder to pin it here for quick access.',
    },
    shared: {
      icon: Share2,
      title: 'No channel or group files',
      body: 'Files stored inside a Telegram channel or group appear here with direct links.',
    },
    trash: {
      icon: Trash2,
      title: 'Trash is empty',
      body: 'Items moved to Trash can be restored or permanently deleted from Telegram.',
    },
  }

  const entry = section === 'settings' ? config.files : config[section]
  const Icon = entry.icon

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-subtle/40 px-6 py-16 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
        <Icon className="h-4.5 w-4.5" />
      </div>
      <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
        {entry.title}
      </h3>
      <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">{entry.body}</p>
      {entry.showUpload && (
        <Button type="button" size="sm" className="mt-4" onClick={onTriggerUpload}>
          <Upload className="h-3.5 w-3.5" />
          Upload files
        </Button>
      )}
    </div>
  )
}
