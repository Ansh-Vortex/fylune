import { create } from 'zustand'
import { createDefaultAiSettings, type AiGatewaySettings } from '@/lib/ai/ai-gateway'
import type { ConnectionState } from '@mtcute/web'
import { hashPasscode, verifyPasscode } from '@/lib/crypto/passcode'
import {
  idbVault,
  type ApiCredentials,
  type SessionMeta,
  type StorageTarget,
} from '@/lib/storage/idb-vault'
import {
  getEnvDefaultCredentials,
  subscribeConnectionState,
} from '@/lib/telegram/client-manager'
import {
  clearAccountConfigCache,
  loadAccountConfigFromTelegram,
  saveAccountConfigToTelegram,
} from '@/lib/telegram/account-config-service'
import {
  restoreTelegramSession,
  revokeAndDisconnectSession,
} from '@/lib/telegram/auth-service'
import {
  clearAllPersistentMediaCache,
  clearDriveRuntimeCache,
} from '@/lib/telegram/drive-service'
import { clearStorageTargetCache } from '@/lib/telegram/storage-target-service'
import { buildTelegramProfile, type TelegramProfile } from '@/lib/telegram/profile-service'
import { getActiveTelegramClient } from '@/lib/telegram/client-manager'

export type AuthPhase =
  | 'bootstrapping'
  | 'unauthenticated'
  | 'authenticated'
  | 'locked'
  | 'offline_recovery'

interface AuthState {
  phase: AuthPhase
  credentials: ApiCredentials | null
  profile: TelegramProfile | null
  sessionMeta: SessionMeta | null
  storageTarget: StorageTarget | null
  hostingRelayUrl: string
  botToken: string
  botUsername: string
  aiSettings: AiGatewaySettings
  connectionState: ConnectionState
  hasPasscode: boolean
  autoLockMinutes: number
  bootMessage: string | null
  isBusy: boolean

  bootstrap: () => Promise<void>
  saveCredentials: (creds: Omit<ApiCredentials, 'updatedAt'>) => Promise<void>
  setStorageTarget: (target: StorageTarget | null) => Promise<void>
  setHostingRelayUrl: (url: string) => Promise<void>
  setBotToken: (token: string, username?: string | null) => Promise<void>
  setAiSettings: (aiSettings: AiGatewaySettings) => Promise<void>
  completeLogin: (profile: TelegramProfile) => Promise<void>
  refreshProfile: () => Promise<void>
  setConnectionState: (state: ConnectionState) => void
  lockApp: () => Promise<void>
  unlockApp: (passcode?: string) => Promise<{ ok: boolean; error?: string }>
  setPasscode: (passcode: string) => Promise<void>
  clearPasscode: (currentPasscode: string) => Promise<{ ok: boolean; error?: string }>
  setAutoLockMinutes: (minutes: number) => Promise<void>
  disconnect: (options?: { revokeRemote?: boolean; clearCredentials?: boolean }) => Promise<void>
}

let unsubConnection: (() => void) | null = null
let bootstrapGeneration = 0

function attachConnectionObserver(set: (partial: Partial<AuthState>) => void) {
  unsubConnection?.()
  unsubConnection = subscribeConnectionState((state) => {
    set({ connectionState: state })
  })
}

export const useAuthStore = create<AuthState>((set, get) => ({
  phase: 'bootstrapping',
  credentials: null,
  profile: null,
  sessionMeta: null,
  storageTarget: null,
  hostingRelayUrl: '',
  botToken: '',
  botUsername: '',
  aiSettings: createDefaultAiSettings(),
  connectionState: 'offline',
  hasPasscode: false,
  autoLockMinutes: 0,
  bootMessage: null,
  isBusy: false,

  bootstrap: async () => {
    const gen = ++bootstrapGeneration
    set({ phase: 'bootstrapping', bootMessage: null })

    try {
      const [
        savedCreds,
        savedPasscode,
        lockState,
        sessionMeta,
        storageTarget,
        hostingRelayUrl,
        savedBotToken,
        savedBotUsername,
        savedAiSettings,
      ] = await Promise.all([
        idbVault.get('apiCredentials'),
        idbVault.get('passcode'),
        idbVault.get('lockState'),
        idbVault.get('sessionMeta'),
        idbVault.get('storageTarget'),
        idbVault.get('hostingRelayUrl'),
        idbVault.get('botToken'),
        idbVault.get('botUsername'),
        idbVault.get('aiSettings'),
      ])

      if (gen !== bootstrapGeneration) return

      const envDefaults = getEnvDefaultCredentials()
      const effectiveCreds: ApiCredentials | null =
        savedCreds ??
        (envDefaults.hasEnvDefaults && envDefaults.apiId !== null
          ? {
              apiId: envDefaults.apiId,
              apiHash: envDefaults.apiHash,
              testMode: envDefaults.testMode,
              updatedAt: Date.now(),
            }
          : null)

      const hasPasscode = savedPasscode !== null
      const autoLockMinutes = lockState?.autoLockMinutes ?? 0

      if (!effectiveCreds) {
        clearDriveRuntimeCache()
        clearAccountConfigCache()
        clearStorageTargetCache()
        set({
          phase: 'unauthenticated',
          credentials: null,
          hasPasscode,
          autoLockMinutes,
          sessionMeta: null,
        })
        return
      }

      const effectiveAi = savedAiSettings ?? createDefaultAiSettings()

      set({
        credentials: effectiveCreds,
        hasPasscode,
        autoLockMinutes,
        sessionMeta,
        storageTarget,
        hostingRelayUrl: hostingRelayUrl ?? '',
        botToken: savedBotToken ?? '',
        botUsername: savedBotUsername ?? '',
        aiSettings: effectiveAi,
      })

      const result = await restoreTelegramSession(effectiveCreds)
      if (gen !== bootstrapGeneration) return
      attachConnectionObserver(set)

      if (result.status === 'authenticated' && result.profile) {
        const latestMeta = await idbVault.get('sessionMeta')
        if (gen !== bootstrapGeneration) return
        const shouldLock = Boolean(lockState?.locked)

        // Pull account-level target & relay config from Telegram Saved Messages across any device/IP
        const remoteConfig = await loadAccountConfigFromTelegram().catch(() => null)
        if (gen !== bootstrapGeneration) return
        let nextTarget = storageTarget
        let nextRelayUrl = hostingRelayUrl ?? ''
        let nextBotToken = savedBotToken ?? ''
        let nextBotUsername = savedBotUsername ?? ''
        let nextAiSettings = effectiveAi

        if (remoteConfig) {
          if (
            remoteConfig.storageTarget &&
            (!nextTarget || remoteConfig.updatedAt >= nextTarget.selectedAt)
          ) {
            nextTarget = remoteConfig.storageTarget
            await idbVault.set('storageTarget', nextTarget)
          }
          if (
            remoteConfig.hostingRelayUrl &&
            (!nextRelayUrl || remoteConfig.updatedAt >= (storageTarget?.selectedAt ?? 0))
          ) {
            nextRelayUrl = remoteConfig.hostingRelayUrl
            await idbVault.set('hostingRelayUrl', nextRelayUrl)
          }
          if (
            remoteConfig.botToken &&
            (!nextBotToken || remoteConfig.updatedAt >= (storageTarget?.selectedAt ?? 0))
          ) {
            nextBotToken = remoteConfig.botToken
            await idbVault.set('botToken', nextBotToken)
          }
          if (
            remoteConfig.botUsername &&
            (!nextBotUsername || remoteConfig.updatedAt >= (storageTarget?.selectedAt ?? 0))
          ) {
            nextBotUsername = remoteConfig.botUsername
            await idbVault.set('botUsername', nextBotUsername)
          }
          if (
            remoteConfig.aiSettings &&
            remoteConfig.aiSettings.updatedAt > nextAiSettings.updatedAt
          ) {
            nextAiSettings = remoteConfig.aiSettings
            await idbVault.set('aiSettings', nextAiSettings)
          }
        }

        if (gen !== bootstrapGeneration) return
        set({
          phase: shouldLock ? 'locked' : 'authenticated',
          profile: result.profile,
          sessionMeta: latestMeta,
          storageTarget: nextTarget,
          hostingRelayUrl: nextRelayUrl,
          botToken: nextBotToken,
          botUsername: nextBotUsername,
          aiSettings: nextAiSettings,
          bootMessage: null,
        })
        return
      }

      if (result.status === 'offline') {
        set({
          phase: 'offline_recovery',
          bootMessage: result.message ?? 'Offline — unable to reach Telegram servers.',
        })
        return
      }

      clearDriveRuntimeCache()
      clearAccountConfigCache()
      clearStorageTargetCache()
      set({
        phase: 'unauthenticated',
        profile: null,
        sessionMeta: null,
        bootMessage: result.status === 'revoked' ? (result.message ?? null) : null,
      })
    } catch (err) {
      if (gen !== bootstrapGeneration) return
      clearDriveRuntimeCache()
      clearAccountConfigCache()
      clearStorageTargetCache()
      set({
        phase: 'unauthenticated',
        profile: null,
        sessionMeta: null,
        bootMessage: err instanceof Error ? err.message : 'Unable to restore session.',
      })
    }
  },

  saveCredentials: async (creds) => {
    const record: ApiCredentials = {
      ...creds,
      updatedAt: Date.now(),
    }
    await idbVault.set('apiCredentials', record)
    set({ credentials: record })
  },

  setStorageTarget: async (target) => {
    if (target) {
      await idbVault.set('storageTarget', target)
    } else {
      await idbVault.remove('storageTarget')
    }
    set({ storageTarget: target })
    void saveAccountConfigToTelegram({
      storageTarget: target,
      hostingRelayUrl: get().hostingRelayUrl,
      botToken: get().botToken,
      botUsername: get().botUsername,
      aiSettings: get().aiSettings,
    })
  },

  setHostingRelayUrl: async (url) => {
    const clean = url.trim().replace(/\/+$/, '')
    if (clean) {
      await idbVault.set('hostingRelayUrl', clean)
    } else {
      await idbVault.remove('hostingRelayUrl')
    }
    set({ hostingRelayUrl: clean })
    void saveAccountConfigToTelegram({
      storageTarget: get().storageTarget,
      hostingRelayUrl: clean,
      botToken: get().botToken,
      botUsername: get().botUsername,
      aiSettings: get().aiSettings,
    })
  },

  setBotToken: async (token, username) => {
    const clean = token.trim()
    const cleanUsername = clean ? (username?.trim().replace(/^@+/, '') ?? '') : ''
    if (clean) {
      await idbVault.set('botToken', clean)
      if (cleanUsername) {
        await idbVault.set('botUsername', cleanUsername)
      } else {
        await idbVault.remove('botUsername')
      }
    } else {
      await idbVault.remove('botToken')
      await idbVault.remove('botUsername')
    }
    set({ botToken: clean, botUsername: cleanUsername })
    await saveAccountConfigToTelegram({
      storageTarget: get().storageTarget,
      hostingRelayUrl: get().hostingRelayUrl,
      botToken: clean,
      botUsername: cleanUsername,
      aiSettings: get().aiSettings,
    })
  },

  setAiSettings: async (nextSettings) => {
    const stamped: AiGatewaySettings = {
      ...nextSettings,
      updatedAt: Date.now(),
    }
    await idbVault.set('aiSettings', stamped)
    set({ aiSettings: stamped })
    await saveAccountConfigToTelegram({
      storageTarget: get().storageTarget,
      hostingRelayUrl: get().hostingRelayUrl,
      botToken: get().botToken,
      botUsername: get().botUsername,
      aiSettings: stamped,
    })
  },

  completeLogin: async (profile) => {
    bootstrapGeneration += 1
    attachConnectionObserver(set)
    const sessionMeta = await idbVault.get('sessionMeta')
    await idbVault.set('lockState', {
      locked: false,
      lockedAt: null,
      autoLockMinutes: get().autoLockMinutes,
    })

    // Immediately restore storage target, bot token & hosting config from the Telegram account on any device/IP
    const remoteConfig = await loadAccountConfigFromTelegram().catch(() => null)
    let resolvedTarget = get().storageTarget
    let resolvedRelay = get().hostingRelayUrl
    let resolvedBotToken = get().botToken
    let resolvedBotUsername = get().botUsername
    let resolvedAiSettings = get().aiSettings

    if (remoteConfig) {
      if (remoteConfig.storageTarget) {
        resolvedTarget = remoteConfig.storageTarget
        await idbVault.set('storageTarget', resolvedTarget)
      }
      if (remoteConfig.hostingRelayUrl) {
        resolvedRelay = remoteConfig.hostingRelayUrl
        await idbVault.set('hostingRelayUrl', resolvedRelay)
      }
      if (remoteConfig.botToken) {
        resolvedBotToken = remoteConfig.botToken
        await idbVault.set('botToken', resolvedBotToken)
      }
      if (remoteConfig.botUsername) {
        resolvedBotUsername = remoteConfig.botUsername
        await idbVault.set('botUsername', resolvedBotUsername)
      }
      if (remoteConfig.aiSettings) {
        resolvedAiSettings = remoteConfig.aiSettings
        await idbVault.set('aiSettings', resolvedAiSettings)
      }
    } else if (
      resolvedTarget ||
      resolvedRelay ||
      resolvedBotToken ||
      Object.keys(resolvedAiSettings.profiles).length > 0
    ) {
      await saveAccountConfigToTelegram({
        storageTarget: resolvedTarget,
        hostingRelayUrl: resolvedRelay,
        botToken: resolvedBotToken,
        botUsername: resolvedBotUsername,
        aiSettings: resolvedAiSettings,
      })
    }

    set({
      phase: 'authenticated',
      profile,
      sessionMeta,
      storageTarget: resolvedTarget,
      hostingRelayUrl: resolvedRelay,
      botToken: resolvedBotToken,
      botUsername: resolvedBotUsername,
      aiSettings: resolvedAiSettings,
      bootMessage: null,
    })
  },

  refreshProfile: async () => {
    const client = getActiveTelegramClient()
    if (!client) return
    try {
      const me = await client.getMe()
      const profile = await buildTelegramProfile(client, me)
      set({ profile })
    } catch {
      // Ignore transient profile refresh failures
    }
  },

  setConnectionState: (connectionState) => {
    set({ connectionState })
  },

  lockApp: async () => {
    const { phase, autoLockMinutes } = get()
    if (phase !== 'authenticated') return
    await idbVault.set('lockState', {
      locked: true,
      lockedAt: Date.now(),
      autoLockMinutes,
    })
    set({ phase: 'locked' })
  },

  unlockApp: async (passcode) => {
    const record = await idbVault.get('passcode')
    const { autoLockMinutes } = get()

    if (record) {
      if (!passcode || passcode.length === 0) {
        return { ok: false, error: 'Enter your local passcode to unlock.' }
      }
      const valid = await verifyPasscode(passcode, record)
      if (!valid) {
        return { ok: false, error: 'Incorrect passcode. Please try again.' }
      }
    }

    await idbVault.set('lockState', {
      locked: false,
      lockedAt: null,
      autoLockMinutes,
    })
    set({ phase: 'authenticated' })
    return { ok: true }
  },

  setPasscode: async (passcode) => {
    const record = await hashPasscode(passcode)
    await idbVault.set('passcode', record)
    set({ hasPasscode: true })
  },

  clearPasscode: async (currentPasscode) => {
    const record = await idbVault.get('passcode')
    if (!record) {
      set({ hasPasscode: false })
      return { ok: true }
    }
    const valid = await verifyPasscode(currentPasscode, record)
    if (!valid) {
      return { ok: false, error: 'Current passcode is incorrect.' }
    }
    await idbVault.remove('passcode')
    set({ hasPasscode: false })
    return { ok: true }
  },

  setAutoLockMinutes: async (minutes) => {
    const currentLock = await idbVault.get('lockState')
    await idbVault.set('lockState', {
      locked: currentLock?.locked ?? false,
      lockedAt: currentLock?.lockedAt ?? null,
      autoLockMinutes: minutes,
    })
    set({ autoLockMinutes: minutes })
  },

  disconnect: async (options) => {
    bootstrapGeneration += 1
    const revokeRemote = options?.revokeRemote ?? true
    const clearCredentials = options?.clearCredentials ?? false
    set({ isBusy: true })

    try {
      unsubConnection?.()
      unsubConnection = null
      clearDriveRuntimeCache()
      clearAccountConfigCache()
      clearStorageTargetCache()
      await clearAllPersistentMediaCache().catch(() => undefined)
      await revokeAndDisconnectSession(revokeRemote)
      if (clearCredentials) {
        await idbVault.remove('apiCredentials')
      }
      set({
        phase: 'unauthenticated',
        profile: null,
        sessionMeta: null,
        storageTarget: null,
        hostingRelayUrl: '',
        botToken: '',
        botUsername: '',
        aiSettings: createDefaultAiSettings(),
        connectionState: 'offline',
        hasPasscode: false,
        credentials: clearCredentials ? null : get().credentials,
        bootMessage: null,
      })
    } finally {
      set({ isBusy: false })
    }
  },
}))
