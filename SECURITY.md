# Security Policy

## Threat Model & Architectural Boundaries

Fylune is a **browser-first, client-only** unofficial Telegram MTProto client built with `@mtcute/web`. There is no Fylune application server, database, or telemetry endpoint.

### What stays local

- **Telegram API Credentials (`api_id`, `api_hash`)**: Entered by the user (or optionally baked into a self-hosted build via Vite env vars) and stored locally in IndexedDB (`fylune-vault`).
- **MTProto Authorization Keys & Session State**: Managed by `@mtcute/web` inside IndexedDB (`fylune-mtproto-session`).
- **Verification Codes & 2FA Cloud Passwords**: Used ephemerally in memory during the MTProto SRP handshake and never persisted or logged.

### Limitations of Browser-Based Persistence

Local persistence in IndexedDB **does not guarantee encryption or confidentiality** on a compromised or shared device:

1. **Same-Origin Scripts / XSS**: Any JavaScript executing on the same origin can read IndexedDB. Always self-host on a dedicated domain/origin with strict Content Security Policy (CSP) headers.
2. **Browser Extensions & Physical Access**: Privileged browser extensions or anyone with access to your unlocked OS profile can inspect IndexedDB or active memory.
3. **UI Lock Passcode**: Fylune's local passcode uses Web Crypto `PBKDF2-SHA256` (150,000 iterations, random 16-byte salt) to lock the user interface screen and unmount the dashboard. It is a **screen lock**, not full-disk encryption for IndexedDB.
4. **Session Strings**: Fylune never displays, exports, or transmits raw MTProto session strings.

### Session Revocation

Connecting Fylune creates a standard active device session on your Telegram account. You can revoke it at any time from:

- Fylune: **Account Menu → Disconnect account** or **Settings → Revoke & Disconnect** (calls `auth.logOut` and deletes local IndexedDB stores).
- Official Telegram Client: **Settings → Devices → Terminate Session**.

## Reporting a Vulnerability

If you discover a security issue (such as credential leakage, XSS vector, or session handling flaw):

1. **Do not** open a public GitHub issue with exploit details.
2. Report it privately via [GitHub Security Advisories](https://github.com/Ansh-Vortex/fylune/security/advisories/new) (`Security → Advisories → Report a vulnerability`).
3. Include reproduction steps, affected files/versions, and potential impact. We will acknowledge reports promptly and coordinate a fix before public disclosure.
