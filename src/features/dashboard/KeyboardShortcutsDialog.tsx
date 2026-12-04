import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'

interface KeyboardShortcutsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const SHORTCUTS = [
  { keys: ['Click'], label: 'Open folder or play / preview file' },
  { keys: ['Ctrl / ⌘', 'Click'], label: 'Select or multi-select items' },
  { keys: ['Shift', 'Click'], label: 'Select a range of items' },
  { keys: ['Ctrl / ⌘', 'A'], label: 'Select all visible items' },
  { keys: ['Ctrl / ⌘', 'C'], label: 'Copy selected files (syncs to PC clipboard)' },
  { keys: ['Ctrl / ⌘', 'X'], label: 'Cut selected files to move' },
  { keys: ['Ctrl / ⌘', 'V'], label: 'Paste files or PC screenshots / uploads' },
  { keys: ['Delete'], label: 'Move selected items to Trash' },
  { keys: ['Alt', '← / →'], label: 'Previous / next file inside preview modal' },
  { keys: ['Ctrl / ⌘', 'K'], label: 'Open Command Palette' },
  { keys: ['Ctrl / ⌘', 'B'], label: 'Collapse or expand sidebar' },
  { keys: ['/'], label: 'Focus file search' },
  { keys: ['?'], label: 'Show keyboard shortcuts' },
  { keys: ['Space'], label: 'Toggle item selection' },
  { keys: ['Esc'], label: 'Clear selection' },
] as const

export function KeyboardShortcutsDialog({ open, onOpenChange }: KeyboardShortcutsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription>
            Navigate folders, search your Telegram files, and control workspace views quickly.
          </DialogDescription>
        </DialogHeader>

        <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {SHORTCUTS.map((entry) => (
            <div
              key={entry.label}
              className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-[13px]"
            >
              <span className="min-w-0 text-foreground">{entry.label}</span>
              <div className="flex shrink-0 items-center gap-1">
                {entry.keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
