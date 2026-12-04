import { tl } from '@mtcute/web'

export interface MappedTelegramError {
  code: string
  message: string
  isSessionInvalid: boolean
  needsPassword: boolean
  retryAfterSeconds?: number
}

const SESSION_INVALID_CODES = new Set([
  'AUTH_KEY_UNREGISTERED',
  'AUTH_KEY_INVALID',
  'SESSION_REVOKED',
  'SESSION_EXPIRED',
  'USER_DEACTIVATED',
  'USER_DEACTIVATED_BAN',
])

export function mapTelegramError(err: unknown): MappedTelegramError {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return {
      code: 'ABORTED',
      message: 'Operation was cancelled.',
      isSessionInvalid: false,
      needsPassword: false,
    }
  }

  if (tl.RpcError.is(err)) {
    const text = err.text

    if (text === 'SESSION_PASSWORD_NEEDED') {
      return {
        code: text,
        message: 'Two-step verification password is required for this account.',
        isSessionInvalid: false,
        needsPassword: true,
      }
    }

    if (text === 'PASSWORD_HASH_INVALID') {
      return {
        code: text,
        message: 'Incorrect two-step verification password. Please try again.',
        isSessionInvalid: false,
        needsPassword: true,
      }
    }

    if (text === 'PHONE_NUMBER_INVALID') {
      return {
        code: text,
        message: 'Enter a valid phone number in international format (e.g. +14155550100).',
        isSessionInvalid: false,
        needsPassword: false,
      }
    }

    if (text === 'PHONE_CODE_INVALID') {
      return {
        code: text,
        message: 'Invalid verification code. Check your Telegram app or SMS and try again.',
        isSessionInvalid: false,
        needsPassword: false,
      }
    }

    if (text === 'PHONE_CODE_EXPIRED') {
      return {
        code: text,
        message: 'The verification code expired. Request a new code to continue.',
        isSessionInvalid: false,
        needsPassword: false,
      }
    }

    if (text === 'API_ID_INVALID' || text === 'API_ID_PUBLISHED_FLOOD') {
      return {
        code: text,
        message:
          'Telegram rejected these API credentials. Verify your API ID and API Hash from my.telegram.org.',
        isSessionInvalid: false,
        needsPassword: false,
      }
    }

    if (text === 'AUTH_TOKEN_EXPIRED' || text === 'AUTH_TOKEN_INVALID') {
      return {
        code: text,
        message: 'QR login token expired before confirmation. Generate a fresh code and try again.',
        isSessionInvalid: false,
        needsPassword: false,
      }
    }

    if (text === 'AUTH_TOKEN_ALREADY_ACCEPTED') {
      return {
        code: text,
        message: 'This QR token was already used. Refreshing a new login token.',
        isSessionInvalid: false,
        needsPassword: false,
      }
    }

    if (text.startsWith('FLOOD_WAIT_')) {
      const secs = Number(text.replace('FLOOD_WAIT_', '')) || 30
      return {
        code: 'FLOOD_WAIT',
        message: `Too many requests to Telegram. Please wait ${secs} seconds before retrying.`,
        isSessionInvalid: false,
        needsPassword: false,
        retryAfterSeconds: secs,
      }
    }

    if (SESSION_INVALID_CODES.has(text)) {
      return {
        code: text,
        message: 'Your Telegram session is no longer active or was revoked from another device.',
        isSessionInvalid: true,
        needsPassword: false,
      }
    }

    return {
      code: text,
      message: `Telegram returned an error (${text}).`,
      isSessionInvalid: false,
      needsPassword: false,
    }
  }

  if (err instanceof Error) {
    const msg = err.message.toLowerCase()
    if (err.name === 'AbortError' || msg === 'aborted' || msg.includes('cancelled')) {
      return {
        code: 'ABORTED',
        message: 'Operation was cancelled.',
        isSessionInvalid: false,
        needsPassword: false,
      }
    }
    if (msg.includes('destroyed')) {
      return {
        code: 'CLIENT_RESET',
        message: 'Connection was reset after credentials changed. Please retry.',
        isSessionInvalid: false,
        needsPassword: false,
      }
    }
    if (
      msg.includes('websocket') ||
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network error') ||
      msg.includes('econn') ||
      msg.includes('timeout')
    ) {
      return {
        code: 'NETWORK_ERROR',
        message:
          'Unable to reach Telegram WebSocket servers (wss://*.web.telegram.org). Check your internet, VPN, or firewall.',
        isSessionInvalid: false,
        needsPassword: false,
      }
    }
    return {
      code: 'CLIENT_ERROR',
      message: err.message || 'An unexpected client error occurred.',
      isSessionInvalid: false,
      needsPassword: false,
    }
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: 'An unexpected error occurred while communicating with Telegram.',
    isSessionInvalid: false,
    needsPassword: false,
  }
}
