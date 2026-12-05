import * as React from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AI_GATEWAY_PRESETS,
  type AiGatewayId,
  type AiGatewaySettings,
  type AiWireProtocol,
  createDefaultAiSettings,
  fetchGatewayModels,
  getGatewayPreset,
  parseCustomHeadersJson,
  resolveActiveProviderConfig,
  testAiGatewayConnection,
  validateGatewayBaseUrl,
} from '@/lib/ai/ai-gateway'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'

interface ConnectionResultState {
  ok: boolean
  message: string
}

export function AiGatewayPanel() {
  const aiSettings = useAuthStore((s) => s.aiSettings)
  const setAiSettings = useAuthStore((s) => s.setAiSettings)

  const resolvedSettings = aiSettings ?? createDefaultAiSettings()
  const activeGateway = resolvedSettings.activeGateway

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            BYOK AI Gateways
          </h2>
          <Badge variant="outline" className="text-[11px]">
            Direct Browser · Zero Proxy
          </Badge>
        </div>
        <span className="text-[12px] text-muted-foreground">
          Active: <strong className="text-foreground">{getGatewayPreset(activeGateway).name}</strong>
        </span>
      </div>

      {/* Gateway Picker Grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {AI_GATEWAY_PRESETS.map((preset) => {
          const profile = resolvedSettings.profiles[preset.id]
          const isSelected = activeGateway === preset.id
          const isConfigured = preset.requiresApiKey
            ? Boolean(profile?.apiKey?.trim())
            : Boolean(profile?.baseUrl?.trim() || preset.isLocal)

          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`ai-gateway-${preset.id}`}
              onClick={() => {
                if (isSelected) return
                const next: AiGatewaySettings = {
                  ...resolvedSettings,
                  activeGateway: preset.id,
                  updatedAt: Date.now(),
                }
                void setAiSettings(next)
              }}
              className={cn(
                'flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer',
                isSelected
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-background text-foreground hover:bg-surface',
              )}
            >
              <div className="flex w-full items-center justify-between gap-1.5">
                <span className="truncate text-[12.5px] font-medium">{preset.name}</span>
                {isConfigured && (
                  <span
                    title={preset.requiresApiKey ? 'API key saved' : 'Ready'}
                    className={cn(
                      'h-2 w-2 shrink-0 rounded-full',
                      isSelected ? 'bg-emerald-400' : 'bg-emerald-500',
                    )}
                  />
                )}
              </div>
              <span
                className={cn(
                  'line-clamp-1 text-[10.5px]',
                  isSelected ? 'text-background/75' : 'text-muted-foreground',
                )}
              >
                {preset.id === 'custom'
                  ? 'Any 3rd-party URL'
                  : preset.isLocal
                    ? 'Localhost'
                    : preset.protocol === 'openai'
                      ? 'OpenAI API'
                      : preset.protocol === 'anthropic'
                        ? 'Messages API'
                        : 'Gemini API'}
              </span>
            </button>
          )
        })}
      </div>

      {/* Key by gateway + hydration readiness so saving edits keeps testResult and fetchedModels mounted */}
      <AiGatewayEditor
        key={`${activeGateway}:${aiSettings === null ? 'pending' : 'ready'}`}
        gatewayId={activeGateway}
        settings={resolvedSettings}
        onSaveSettings={setAiSettings}
      />
    </section>
  )
}

interface AiGatewayEditorProps {
  gatewayId: AiGatewayId
  settings: AiGatewaySettings
  onSaveSettings: (next: AiGatewaySettings) => Promise<void>
}

function AiGatewayEditor({ gatewayId, settings, onSaveSettings }: AiGatewayEditorProps) {
  const preset = getGatewayPreset(gatewayId)
  const resolved = resolveActiveProviderConfig(settings, gatewayId)

  const [baseUrl, setBaseUrl] = React.useState(resolved.baseUrl)
  const [model, setModel] = React.useState(resolved.model)
  const [apiKey, setApiKey] = React.useState(resolved.apiKey)
  const [protocol, setProtocol] = React.useState<AiWireProtocol>(resolved.protocol)
  const [customHeaders, setCustomHeaders] = React.useState(resolved.customHeaders)
  const [showKey, setShowKey] = React.useState(false)
  const [showAdvancedHeaders, setShowAdvancedHeaders] = React.useState(
    Boolean(resolved.customHeaders),
  )

  const [fetchedModels, setFetchedModels] = React.useState<string[]>([])
  const [fetchingModels, setFetchingModels] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [testing, setTesting] = React.useState(false)
  const [testResult, setTestResult] = React.useState<ConnectionResultState | null>(null)

  const buildCandidateSettings = (): AiGatewaySettings | null => {
    const urlCheck = validateGatewayBaseUrl(baseUrl)
    if (!urlCheck.ok) {
      toast.error(urlCheck.error)
      return null
    }
    const cleanModel = model.trim()
    if (!cleanModel) {
      toast.error('Enter or select a model ID.')
      return null
    }
    const headersCheck = parseCustomHeadersJson(customHeaders)
    if (!headersCheck.ok) {
      toast.error(headersCheck.error)
      return null
    }

    return {
      activeGateway: gatewayId,
      profiles: {
        ...settings.profiles,
        [gatewayId]: {
          baseUrl: urlCheck.url,
          model: cleanModel,
          apiKey: apiKey.trim(),
          ...(gatewayId === 'custom' ? { protocol } : {}),
          ...(customHeaders.trim() ? { customHeaders: customHeaders.trim() } : {}),
        },
      },
      updatedAt: Date.now(),
    }
  }

  const handleSave = async () => {
    const next = buildCandidateSettings()
    if (!next) return
    setSaving(true)
    try {
      await onSaveSettings(next)
      toast.success(`Saved ${preset.name} gateway settings`)
    } finally {
      setSaving(false)
    }
  }

  const handleSaveAndTest = async () => {
    const next = buildCandidateSettings()
    if (!next) return
    if (preset.requiresApiKey && !apiKey.trim()) {
      toast.error(`Enter your ${preset.name} API key first.`)
      return
    }

    setTesting(true)
    setTestResult(null)
    try {
      await onSaveSettings(next)
      const started = performance.now()
      const res = await testAiGatewayConnection(next, gatewayId)
      const ms = Math.round(performance.now() - started)
      setTestResult({
        ok: true,
        message: `Connected (${ms}ms) · Model "${res.model}" replied: "${res.text.slice(0, 60)}"`,
      })
      toast.success(`${preset.name} connection verified`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed.'
      setTestResult({ ok: false, message: msg })
      toast.error(msg)
    } finally {
      setTesting(false)
    }
  }

  const handleFetchModels = async () => {
    const urlCheck = validateGatewayBaseUrl(baseUrl)
    if (!urlCheck.ok) {
      toast.error(urlCheck.error)
      return
    }
    const headersCheck = parseCustomHeadersJson(customHeaders)
    if (!headersCheck.ok) {
      toast.error(headersCheck.error)
      return
    }

    const candidate: AiGatewaySettings = {
      activeGateway: gatewayId,
      profiles: {
        ...settings.profiles,
        [gatewayId]: {
          baseUrl: urlCheck.url,
          model: model.trim() || preset.defaultModel,
          apiKey: apiKey.trim(),
          ...(gatewayId === 'custom' ? { protocol } : {}),
          ...(customHeaders.trim() ? { customHeaders: customHeaders.trim() } : {}),
        },
      },
      updatedAt: settings.updatedAt,
    }

    setFetchingModels(true)
    try {
      const models = await fetchGatewayModels(candidate, gatewayId)
      setFetchedModels(models)
      if (models.length === 0) {
        toast.info('No models returned by this endpoint.')
      } else {
        toast.success(`Loaded ${models.length} models from ${preset.name}`)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load models.'
      toast.error(msg)
    } finally {
      setFetchingModels(false)
    }
  }

  const handleClearProfile = async () => {
    const nextProfiles = { ...settings.profiles }
    delete nextProfiles[gatewayId]
    await onSaveSettings({
      activeGateway: gatewayId,
      profiles: nextProfiles,
      updatedAt: Date.now(),
    })
    setBaseUrl(preset.defaultBaseUrl)
    setModel(preset.defaultModel)
    setApiKey('')
    setProtocol(preset.protocol)
    setCustomHeaders('')
    setFetchedModels([])
    setTestResult(null)
    toast.success(`Cleared ${preset.name} profile`)
  }

  const modelChips = Array.from(
    new Set([...fetchedModels.slice(0, 12), ...preset.suggestedModels]),
  )

  return (
    <div className="rounded-xl border border-border bg-background">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-foreground" />
            <h3 className="text-[13.5px] font-semibold text-foreground">{preset.name}</h3>
            {preset.supportsVision && <Badge variant="secondary">Vision</Badge>}
            {preset.supportsAudio && <Badge variant="secondary">Audio</Badge>}
            {preset.supportsPdfNative && <Badge variant="secondary">PDF</Badge>}
            {preset.isLocal && <Badge variant="outline">Localhost</Badge>}
          </div>
          <p className="text-[12px] text-muted-foreground">{preset.tagline}</p>
        </div>

        <a
          href={preset.docsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:bg-surface"
        >
          {preset.isLocal ? 'Docs' : 'Get API Key'}
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {/* Form Fields */}
      <div className="space-y-4 p-4">
        {gatewayId === 'custom' && (
          <div className="space-y-1.5">
            <label className="text-[12px] font-medium text-foreground">Wire Protocol</label>
            <Select
              value={protocol}
              onValueChange={(value) => setProtocol(value as AiWireProtocol)}
            >
              <SelectTrigger data-testid="ai-custom-protocol" className="h-8 bg-surface text-[12.5px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="openai">
                  OpenAI-Compatible (/chat/completions — LM Studio, vLLM, LiteLLM, Azure, Together, Fireworks)
                </SelectItem>
                <SelectItem value="anthropic">
                  Anthropic Messages (/messages — Claude-compatible proxies)
                </SelectItem>
                <SelectItem value="gemini">
                  Google Gemini (:generateContent — Gemini-compatible proxies)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="ai-base-url" className="text-[12px] font-medium text-foreground">
                Gateway Base URL
              </label>
              {baseUrl !== preset.defaultBaseUrl && (
                <button
                  type="button"
                  onClick={() => setBaseUrl(preset.defaultBaseUrl)}
                  className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}
            </div>
            <Input
              id="ai-base-url"
              data-testid="ai-base-url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={preset.defaultBaseUrl}
              className="h-8 bg-surface font-mono text-[12px]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="ai-model-id" className="text-[12px] font-medium text-foreground">
                Model ID
              </label>
              <button
                type="button"
                data-testid="ai-fetch-models"
                disabled={fetchingModels}
                onClick={() => void handleFetchModels()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground hover:underline disabled:opacity-50 cursor-pointer"
              >
                {fetchingModels ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                Fetch models
              </button>
            </div>
            <Input
              id="ai-model-id"
              data-testid="ai-model-id"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={preset.defaultModel}
              className="h-8 bg-surface font-mono text-[12px]"
            />
          </div>
        </div>

        {/* Suggested / Fetched Model Chips */}
        {modelChips.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] text-muted-foreground">
              {fetchedModels.length > 0
                ? `Available models (${fetchedModels.length} fetched):`
                : 'Quick model presets:'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {modelChips.map((chip) => {
                const selected = model.trim() === chip
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setModel(chip)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors cursor-pointer',
                      selected
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-surface text-foreground hover:bg-background',
                    )}
                  >
                    <Cpu className="h-2.5 w-2.5" />
                    {chip}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* API Key */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="ai-api-key" className="text-[12px] font-medium text-foreground">
              API Key {!preset.requiresApiKey && '(Optional for local / open endpoints)'}
            </label>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Input
                id="ai-api-key"
                data-testid="ai-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={preset.keyPlaceholder}
                className="h-8 bg-surface pr-8 font-mono text-[12px]"
              />
              <button
                type="button"
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Ollama CORS Tip */}
        {gatewayId === 'ollama' && (
          <div className="rounded-lg border border-border-subtle bg-surface px-3 py-2 text-[11.5px] text-muted-foreground">
            Running Ollama in a browser requires CORS enabled on Ollama:{' '}
            <code className="rounded bg-background px-1 py-0.5 font-mono text-[11px] text-foreground">
              OLLAMA_ORIGINS=&quot;*&quot; ollama serve
            </code>
          </div>
        )}

        {/* Custom HTTP Headers JSON (Collapsible) */}
        <div className="rounded-lg border border-border-subtle bg-surface/60">
          <button
            type="button"
            onClick={() => setShowAdvancedHeaders((prev) => !prev)}
            className="flex w-full items-center justify-between px-3 py-2 text-[12px] font-medium text-foreground cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 text-muted-foreground" />
              Custom HTTP Headers (Optional JSON)
            </span>
            {showAdvancedHeaders ? (
              <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            )}
          </button>

          {showAdvancedHeaders && (
            <div className="border-t border-border-subtle p-3 space-y-1.5">
              <textarea
                data-testid="ai-custom-headers"
                value={customHeaders}
                onChange={(e) => setCustomHeaders(e.target.value)}
                rows={2}
                placeholder='{"cf-aig-authorization":"Bearer ...","x-custom-header":"value"}'
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 font-mono text-[11.5px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <p className="text-[11px] text-muted-foreground">
                Useful for Cloudflare AI Gateway, LiteLLM, Azure OpenAI custom headers, or reverse proxies.
              </p>
            </div>
          )}
        </div>

        {/* Connection Test Banner */}
        {testResult && (
          <div
            data-testid="ai-test-result"
            className={cn(
              'flex items-start gap-2 rounded-lg border px-3 py-2 text-[12px]',
              testResult.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-destructive/30 bg-destructive/10 text-destructive',
            )}
          >
            {testResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span className="break-words">{testResult.message}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>
              Keys stay in your browser vault &amp; sync via your private Telegram Saved Messages.
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void handleClearProfile()}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="ai-save-btn"
              disabled={saving || testing}
              onClick={() => void handleSave()}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save
            </Button>
            <Button
              type="button"
              size="sm"
              data-testid="ai-test-btn"
              disabled={saving || testing}
              onClick={() => void handleSaveAndTest()}
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Save &amp; Test Connection
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
