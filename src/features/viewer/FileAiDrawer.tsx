import * as React from 'react'
import {
  BookmarkPlus,
  Check,
  Copy,
  Loader2,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { DriveItem } from '@/features/files/types'
import {
  resolveActiveProviderConfig,
  runAiCompletion,
} from '@/lib/ai/ai-gateway'
import { formatBytes } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

interface FileAiDrawerProps {
  item: DriveItem
  bytes?: Uint8Array
  onClose: () => void
}

const MAX_INLINE_AI_BYTES = 18 * 1024 * 1024

export function FileAiDrawer({ item, bytes, onClose }: FileAiDrawerProps) {
  const aiSettings = useAuthStore((s) => s.aiSettings)
  const updateItemDescription = useWorkspaceStore((s) => s.updateItemDescription)
  const aiConfig = resolveActiveProviderConfig(aiSettings)

  const [prompt, setPrompt] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [answer, setAnswer] = React.useState<string | null>(null)
  const [meta, setMeta] = React.useState<{ model: string; latencyMs: number } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)

  const runPrompt = async (instruction: string) => {
    const cleanPrompt = instruction.trim()
    if (!cleanPrompt) return
    if (!aiConfig.ready) {
      toast.error('Configure an AI gateway key or Ollama in Settings first.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const canAttach = Boolean(bytes && bytes.byteLength <= MAX_INLINE_AI_BYTES)
      const res = await runAiCompletion(aiSettings, {
        systemPrompt:
          'You are Fylune AI Assistant. Give clear, accurate, concise answers based on the attached file content.',
        prompt: canAttach
          ? cleanPrompt
          : `${cleanPrompt}\n\n(File metadata: name="${item.name}", type="${item.mimeType}", size="${formatBytes(item.sizeBytes)}". Binary bytes not attached.)`,
        attachment: canAttach && bytes
          ? {
              fileName: item.name,
              mimeType: item.mimeType,
              bytes,
            }
          : undefined,
        maxTokens: 900,
      })
      setAnswer(res.text)
      setMeta({ model: res.model, latencyMs: res.latencyMs })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI request failed.'
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const quickPrompts: Array<{ label: string; prompt: string }> = [
    { label: 'Summarize', prompt: 'Summarize the key points and purpose of this file concisely.' },
    { label: 'Key facts', prompt: 'Extract the most important facts, entities, or action items.' },
  ]

  if (item.category === 'code') {
    quickPrompts.push({
      label: 'Review code',
      prompt: 'Review this code for bugs, edge cases, and readability improvements.',
    })
  } else if (item.category === 'audio') {
    quickPrompts.push({
      label: 'Transcribe only',
      prompt: 'Transcribe only this audio clearly and accurately.',
    })
  } else if (item.category === 'image') {
    quickPrompts.push({
      label: 'Describe image',
      prompt: 'Describe what is visible in this image including any readable text.',
    })
  }

  return (
    <div
      data-testid="viewer-ai-drawer"
      className="mt-2 rounded-xl border border-border bg-surface p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-foreground" />
          <span className="text-[13px] font-semibold text-foreground">Ask AI</span>
          <Badge variant="outline" className="font-mono text-[10.5px]">
            {aiConfig.preset.name} · {aiConfig.model}
          </Badge>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI drawer"
          className="rounded-md p-1 text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {!aiConfig.ready ? (
        <p className="text-[12px] text-muted-foreground">
          No active BYOK gateway configured yet. Open <strong>Settings &rarr; BYOK AI Gateways</strong> to add OpenAI, Anthropic, Gemini, OpenRouter, Ollama, or a Custom URL.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {quickPrompts.map((qp) => (
              <Button
                key={qp.label}
                type="button"
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={() => {
                  setPrompt(qp.prompt)
                  void runPrompt(qp.prompt)
                }}
                className="h-7 px-2.5 text-[11.5px]"
              >
                {qp.label}
              </Button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              void runPrompt(prompt)
            }}
            className="flex items-center gap-2"
          >
            <Input
              data-testid="viewer-ai-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={`Ask anything about ${item.name}…`}
              disabled={loading}
              className="h-8 bg-background text-[12.5px]"
            />
            <Button
              type="submit"
              size="sm"
              data-testid="viewer-ai-send"
              disabled={loading || !prompt.trim()}
              className="h-8 shrink-0"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Ask
            </Button>
          </form>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[12px] text-destructive">
              {error}
            </div>
          )}

          {answer && (
            <div
              data-testid="viewer-ai-answer"
              className="rounded-lg border border-border-subtle bg-background p-3 space-y-2"
            >
              <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-foreground">
                {answer}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2">
                <span className="font-mono text-[10.5px] text-muted-foreground">
                  {meta ? `${meta.model} · ${meta.latencyMs}ms` : ''}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      await navigator.clipboard.writeText(answer)
                      setCopied(true)
                      window.setTimeout(() => setCopied(false), 1500)
                    }}
                    className="h-7 px-2 text-[11.5px]"
                  >
                    {copied ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void updateItemDescription(item.id, answer)
                    }}
                    className="h-7 px-2 text-[11.5px]"
                  >
                    <BookmarkPlus className="h-3 w-3" />
                    Save to Notes
                  </Button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
