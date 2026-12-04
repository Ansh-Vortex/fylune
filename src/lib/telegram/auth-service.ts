import { SentCode, User, type SentCodeDeliveryType } from '@mtcute/web'
import { idbVault, type ApiCredentials } from '@/lib/storage/idb-vault'
import {
  getOrCreateTelegramClient,
  wipeTelegramSessionStorage,
  getActiveTelegramClient,
} from './client-manager'
import { mapTelegramError } from './errors'
import { buildTelegramProfile, revokeCachedAvatarUrl, type TelegramProfile } from './profile-service'

export interface RestoreSessionResult {
  status: 'authenticated' | 'unauthenticated' | 'revoked' | 'offline'
  profile?: TelegramProfile
  message?: string
}

export interface QrAuthHandlers {
  onQrUrl: (url: string, expiresAt: Date) => void
  onQrScanned: () => void
  requestTwoFactorPassword: (hint: string | null) => Promise<string>
  onInvalidTwoFactorPassword: () => void
}

export interface SentCodeInfo {
  phone: string
  phoneCodeHash: string
  deliveryType: SentCodeDeliveryType
  codeLength: number
  timeoutSeconds: number
}

export type PhoneCodeResult =
  | { status: 'authenticated'; user: User; profile: TelegramProfile }
  | { status: 'code_sent'; info: SentCodeInfo }

export type VerifyCodeResult =
  | { status: 'authenticated'; profile: TelegramProfile }
  | { status: 'password_required'; hint: string | null }

export async function restoreTelegramSession(
  creds: ApiCredentials,
): Promise<RestoreSessionResult> {
  try {
    const client = await getOrCreateTelegramClient(creds)
    await client.prepare()

    const cachedSelf = await client.storage.self.fetch()
    if (!cachedSelf) {
      return { status: 'unauthenticated' }
    }

    await client.connect()
    const me = await client.getMe()
    const profile = await buildTelegramProfile(client, me)

    const existingMeta = await idbVault.get('sessionMeta')
    await idbVault.set('sessionMeta', {
      connectedAt: existingMeta?.connectedAt ?? Date.now(),
      lastVerifiedAt: Date.now(),
      authMethod: existingMeta?.authMethod ?? 'qr',
    })

    return { status: 'authenticated', profile }
  } catch (err) {
    const mapped = mapTelegramError(err)
    if (mapped.isSessionInvalid) {
      await wipeTelegramSessionStorage()
      await idbVault.clearSessionScopedData()
      return { status: 'revoked', message: mapped.message }
    }

    if (mapped.code === 'NETWORK_ERROR' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return {
        status: 'offline',
        message: 'You appear to be offline. Reconnect to verify your Telegram session.',
      }
    }

    return { status: 'unauthenticated', message: mapped.message }
  }
}

export async function authenticateWithQr(
  creds: ApiCredentials,
  handlers: QrAuthHandlers,
  abortSignal: AbortSignal,
): Promise<TelegramProfile> {
  const client = await getOrCreateTelegramClient(creds)
  await client.prepare()
  await client.connect()

  const user = await client.signInQr({
    onUrlUpdated: (url, expires) => {
      handlers.onQrUrl(url, expires)
    },
    onQrScanned: () => {
      handlers.onQrScanned()
    },
    password: async () => {
      const hint = await client.getPasswordHint().catch(() => null)
      return handlers.requestTwoFactorPassword(hint)
    },
    invalidPasswordCallback: () => {
      handlers.onInvalidTwoFactorPassword()
    },
    abortSignal,
  })

  const profile = await buildTelegramProfile(client, user)
  await idbVault.set('sessionMeta', {
    connectedAt: Date.now(),
    lastVerifiedAt: Date.now(),
    authMethod: 'qr',
  })
  return profile
}

export async function sendPhoneLoginCode(
  creds: ApiCredentials,
  phone: string,
  abortSignal?: AbortSignal,
): Promise<PhoneCodeResult> {
  const client = await getOrCreateTelegramClient(creds)
  await client.prepare()
  await client.connect()

  const result = await client.sendCode({ phone, abortSignal })

  if (result instanceof User) {
    const profile = await buildTelegramProfile(client, result)
    await idbVault.set('sessionMeta', {
      connectedAt: Date.now(),
      lastVerifiedAt: Date.now(),
      authMethod: 'phone',
    })
    return { status: 'authenticated', user: result, profile }
  }

  if (result instanceof SentCode) {
    return {
      status: 'code_sent',
      info: {
        phone,
        phoneCodeHash: result.phoneCodeHash,
        deliveryType: result.type,
        codeLength: result.length || 5,
        timeoutSeconds: result.timeout || 60,
      },
    }
  }

  throw new Error('Unexpected response from Telegram sendCode')
}

export async function resendPhoneLoginCode(
  creds: ApiCredentials,
  phone: string,
  phoneCodeHash: string,
  abortSignal?: AbortSignal,
): Promise<SentCodeInfo> {
  const client = await getOrCreateTelegramClient(creds)
  await client.prepare()
  await client.connect()
  const result = await client.resendCode({ phone, phoneCodeHash, abortSignal })
  return {
    phone,
    phoneCodeHash: result.phoneCodeHash,
    deliveryType: result.type,
    codeLength: result.length || 5,
    timeoutSeconds: result.timeout || 60,
  }
}

export async function verifyPhoneLoginCode(
  creds: ApiCredentials,
  params: { phone: string; phoneCodeHash: string; code: string },
  abortSignal?: AbortSignal,
): Promise<VerifyCodeResult> {
  const client = await getOrCreateTelegramClient(creds)
  await client.prepare()
  await client.connect()

  try {
    const user = await client.signIn({
      phone: params.phone,
      phoneCodeHash: params.phoneCodeHash,
      phoneCode: params.code.trim(),
      abortSignal,
    })

    const profile = await buildTelegramProfile(client, user)
    await idbVault.set('sessionMeta', {
      connectedAt: Date.now(),
      lastVerifiedAt: Date.now(),
      authMethod: 'phone',
    })

    return { status: 'authenticated', profile }
  } catch (err) {
    const mapped = mapTelegramError(err)
    if (mapped.needsPassword) {
      const hint = await client.getPasswordHint().catch(() => null)
      return { status: 'password_required', hint }
    }
    throw err
  }
}

export async function verifyTwoFactorPassword(
  creds: ApiCredentials,
  password: string,
  abortSignal?: AbortSignal,
): Promise<TelegramProfile> {
  const client = await getOrCreateTelegramClient(creds)
  await client.prepare()
  await client.connect()
  const user = await client.checkPassword({ password, abortSignal })
  const profile = await buildTelegramProfile(client, user)
  await idbVault.set('sessionMeta', {
    connectedAt: Date.now(),
    lastVerifiedAt: Date.now(),
    authMethod: 'phone',
  })
  return profile
}

export async function revokeAndDisconnectSession(revokeRemote: boolean): Promise<void> {
  const client = getActiveTelegramClient()
  if (revokeRemote && client) {
    try {
      await client.logOut()
    } catch {
      // Even if remote logOut fails (e.g., offline or already revoked), proceed to wipe local storage
    }
  }

  revokeCachedAvatarUrl()
  await wipeTelegramSessionStorage()
  await idbVault.clearSessionScopedData()
}
