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
let avatarGeneration = 0

export function revokeCachedAvatarUrl(): void {
  avatarGeneration += 1
  if (activeAvatarObjectUrl) {
    URL.revokeObjectURL(activeAvatarObjectUrl)
    activeAvatarObjectUrl = null
  }
}

export async function buildTelegramProfile(
  client: TelegramClient,
  user: User,
): Promise<TelegramProfile> {
  const generation = ++avatarGeneration
  let avatarUrl: string | null = null

  if (user.photo) {
    try {
      const bytes = await client.downloadAsBuffer(user.photo.small)
      if (bytes.byteLength > 0) {
        const blob = new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })
        const nextUrl = URL.createObjectURL(blob)
        if (generation === avatarGeneration) {
          if (activeAvatarObjectUrl) {
            URL.revokeObjectURL(activeAvatarObjectUrl)
          }
          activeAvatarObjectUrl = nextUrl
          avatarUrl = nextUrl
        } else {
          // A newer profile build or revoke occurred while fetching
          URL.revokeObjectURL(nextUrl)
          avatarUrl = activeAvatarObjectUrl
        }
      }
    } catch {
      // Avatar fetch is non-fatal; initials fallback will render cleanly
      avatarUrl = null
    }
  } else if (generation === avatarGeneration && activeAvatarObjectUrl) {
    URL.revokeObjectURL(activeAvatarObjectUrl)
    activeAvatarObjectUrl = null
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
