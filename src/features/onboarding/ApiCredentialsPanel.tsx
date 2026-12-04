import * as React from 'react'
import { Check, ChevronDown, ChevronUp, ExternalLink, Eye, EyeOff, KeyRound, Pencil } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import type { ApiCredentials } from '@/lib/storage/idb-vault'

interface ApiCredentialsPanelProps {
  credentials: ApiCredentials | null
  onSave: (creds: Omit<ApiCredentials, 'updatedAt'>) => Promise<void>
}

export function ApiCredentialsPanel({ credentials, onSave }: ApiCredentialsPanelProps) {
  const [isEditing, setIsEditing] = React.useState(credentials === null)
  const [showGuide, setShowGuide] = React.useState(false)
  const [showHash, setShowHash] = React.useState(false)
  const [apiIdInput, setApiIdInput] = React.useState(credentials ? String(credentials.apiId) : '')
  const [apiHashInput, setApiHashInput] = React.useState(credentials?.apiHash ?? '')
  const [testMode, setTestMode] = React.useState(credentials?.testMode ?? false)
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)

  const effectiveEditing = isEditing || credentials === null

  const startEditing = () => {
    if (credentials) {
      setApiIdInput(String(credentials.apiId))
      setApiHashInput(credentials.apiHash)
      setTestMode(credentials.testMode)
    }
    setError(null)
    setIsEditing(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const parsedId = Number.parseInt(apiIdInput.trim(), 10)
    const trimmedHash = apiHashInput.trim()

    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      setError('Enter a valid numeric Telegram API ID.')
      return
    }

    if (!/^[a-f0-9]{32}$/i.test(trimmedHash)) {
      setError('API Hash must be a 32-character hexadecimal string from my.telegram.org.')
      return
    }

    setSaving(true)
    try {
      await onSave({
        apiId: parsedId,
        apiHash: trimmedHash,
        testMode,
      })
      setIsEditing(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save API credentials.')
    } finally {
      setSaving(false)
    }
  }

  if (!effectiveEditing && credentials) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-subtle px-3 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] border border-border bg-background text-muted-foreground">
            <KeyRound className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[12.5px] font-medium text-foreground">
                Telegram API App
              </span>
              <Badge variant="outline" className="font-mono text-[10px]">
                #{credentials.apiId}
              </Badge>
              {credentials.testMode && (
                <Badge variant="warning" className="text-[10px]">
                  Test DC
                </Badge>
              )}
            </div>
            <p className="text-[11.5px] text-muted-foreground">
              Stored locally in IndexedDB · never sent to a backend
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={startEditing}
          className="shrink-0 text-xs"
        >
          <Pencil className="h-3 w-3" />
          Edit
        </Button>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-border bg-surface-subtle p-3.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-medium text-foreground">
            Telegram API Credentials
          </h3>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Provide your own API ID and API Hash from Telegram.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground cursor-pointer"
        >
          How to get keys
          {showGuide ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {showGuide && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="rounded-md border border-border-subtle bg-background p-3 text-[12px] leading-relaxed text-muted-foreground">
              <ol className="list-decimal space-y-1 pl-4">
                <li>
                  Sign in at{' '}
                  <a
                    href="https://my.telegram.org/apps"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-2"
                  >
                    my.telegram.org/apps
                    <ExternalLink className="h-3 w-3" />
                  </a>{' '}
                  with your Telegram phone number.
                </li>
                <li>
                  Open <span className="font-medium text-foreground">API development tools</span> and
                  create an application (platform: Web or Desktop).
                </li>
                <li>
                  Copy the numeric <code className="font-mono text-foreground">App api_id</code> and
                  32-char <code className="font-mono text-foreground">App api_hash</code> below.
                </li>
              </ol>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="telegram-api-id" className="block text-[12px] font-medium text-foreground">
            API ID
          </label>
          <Input
            id="telegram-api-id"
            inputMode="numeric"
            autoComplete="off"
            placeholder="e.g. 12345678"
            value={apiIdInput}
            onChange={(e) => setApiIdInput(e.target.value)}
            className="font-mono text-[12.5px]"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="telegram-api-hash" className="block text-[12px] font-medium text-foreground">
            API Hash
          </label>
          <div className="relative">
            <Input
              id="telegram-api-hash"
              type={showHash ? 'text' : 'password'}
              autoComplete="off"
              placeholder="32-char hex hash"
              value={apiHashInput}
              onChange={(e) => setApiHashInput(e.target.value)}
              className="pr-8 font-mono text-[12.5px]"
            />
            <button
              type="button"
              onClick={() => setShowHash((prev) => !prev)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label={showHash ? 'Hide API hash' : 'Show API hash'}
            >
              {showHash ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
        <label
          htmlFor="telegram-test-dc"
          className="flex items-center gap-2 whitespace-nowrap text-[12px] text-muted-foreground cursor-pointer"
        >
          <Switch
            id="telegram-test-dc"
            checked={testMode}
            onCheckedChange={setTestMode}
          />
          <span>Test DC mode</span>
        </label>

        <div className="flex items-center gap-2">
          {credentials && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setApiIdInput(String(credentials.apiId))
                setApiHashInput(credentials.apiHash)
                setTestMode(credentials.testMode)
                setError(null)
                setIsEditing(false)
              }}
            >
              Cancel
            </Button>
          )}
          <Button type="submit" size="sm" disabled={saving}>
            <Check className="h-3.5 w-3.5" />
            Save credentials
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-[12px] font-medium text-destructive">
          {error}
        </p>
      )}
    </form>
  )
}
