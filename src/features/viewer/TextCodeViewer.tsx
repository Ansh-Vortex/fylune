import * as React from 'react'
import { Check, Copy, Loader2, Pencil, Save, WrapText } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface TextCodeViewerProps {
  initialText: string
  fileName: string
  canEdit: boolean
  onSaveToTelegram: (nextContent: string) => Promise<void>
}

export function TextCodeViewer({
  initialText,
  fileName,
  canEdit,
  onSaveToTelegram,
}: TextCodeViewerProps) {
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState(initialText)
  const [wrap, setWrap] = React.useState(true)
  const [copied, setCopied] = React.useState(false)
  const [saving, setSaving] = React.useState(false)

  const lines = React.useMemo(() => draft.split(/\r?\n/), [draft])
  const isDirty = draft !== initialText

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      toast.error('Clipboard permission unavailable')
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSaveToTelegram(draft)
      setEditing(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save file changes.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-background">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-subtle px-3.5 py-2">
        <div className="flex items-center gap-2 font-mono text-[11.5px] text-muted-foreground">
          <span>{fileName}</span>
          <span>·</span>
          <span>{lines.length} lines</span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setWrap((w) => !w)}
            className={cn('text-xs', wrap && 'bg-accent text-foreground')}
          >
            <WrapText className="h-3.5 w-3.5" />
            Wrap
          </Button>

          <Button type="button" variant="ghost" size="sm" onClick={handleCopy} className="text-xs">
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>

          {canEdit && !editing && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditing(true)}
              className="text-xs"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
          )}

          {editing && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraft(initialText)
                  setEditing(false)
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!isDirty || saving}
                onClick={handleSave}
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save to Telegram
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Body */}
      {editing ? (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          spellCheck={false}
          className={cn(
            'h-[58vh] w-full resize-none bg-background p-4 font-mono text-[12.5px] leading-relaxed text-foreground focus:outline-none',
            wrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto',
          )}
        />
      ) : (
        <div className="h-[58vh] overflow-auto bg-background p-3 font-mono text-[12.5px] leading-relaxed">
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-surface-subtle/70">
                  <td className="w-10 select-none pr-4 text-right align-top text-[11px] tabular-nums text-subtle-foreground">
                    {idx + 1}
                  </td>
                  <td
                    className={cn(
                      'text-foreground',
                      wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre',
                    )}
                  >
                    {line || ' '}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
