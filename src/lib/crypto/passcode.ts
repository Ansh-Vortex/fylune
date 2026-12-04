export interface PasscodeRecord {
  hashHex: string
  saltHex: string
  iterations: number
  updatedAt: number
}

const DEFAULT_ITERATIONS = 150_000

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim()
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  }
  return diff === 0
}

async function deriveKeyBits(
  passcode: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const encoder = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  )
  const saltBuffer = new Uint8Array(salt).buffer
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  )
  return new Uint8Array(bits)
}

export async function hashPasscode(passcode: string): Promise<PasscodeRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const derived = await deriveKeyBits(passcode, salt, DEFAULT_ITERATIONS)
  return {
    hashHex: toHex(derived),
    saltHex: toHex(salt),
    iterations: DEFAULT_ITERATIONS,
    updatedAt: Date.now(),
  }
}

export async function verifyPasscode(
  passcode: string,
  record: PasscodeRecord,
): Promise<boolean> {
  const salt = fromHex(record.saltHex)
  const expected = fromHex(record.hashHex)
  const derived = await deriveKeyBits(passcode, salt, record.iterations)
  return constantTimeEqual(derived, expected)
}
