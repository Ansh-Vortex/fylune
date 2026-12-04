import type { TelegramClient, User, UserStatus } from '@mtcute/web'

export interface TelegramProfile {
  id: number
  displayName: string
  firstName: string
  lastName: string | null
  username: string | null
  phoneNumber: string | null
  isPremium: boolean
  isVerified: boolean
  dcId: number | null
  avatarUrl: string | null
  status: UserStatus
}

let activeAvatarObjectUrl: string | null = null

export function revokeCachedAvatarUrl(): void {
  if (activeAvatarObjectUrl) {
    URL.revokeObjectURL(activeAvatarObjectUrl)
    activeAvatarObjectUrl = null
  }
}

export async function buildTelegramProfile(
  client: TelegramClient,
  user: User,
): Promise<TelegramProfile> {
  let avatarUrl: string | null = null

  if (user.photo) {
    try {
      const bytes = await client.downloadAsBuffer(user.photo.small)
      if (bytes.byteLength > 0) {
        revokeCachedAvatarUrl()
        const blob = new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })
        avatarUrl = URL.createObjectURL(blob)
        activeAvatarObjectUrl = avatarUrl
      }
    } catch {
      // Avatar fetch is non-fatal; initials fallback will render cleanly
      avatarUrl = null
    }
  } else {
    revokeCachedAvatarUrl()
  }

  return {
    id: user.id,
    displayName: user.displayName || user.firstName || 'Telegram User',
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
    phoneNumber: user.phoneNumber,
    isPremium: user.isPremium,
    isVerified: user.isVerified,
    dcId: user.dcId,
    avatarUrl,
    status: user.status,
  }
}
