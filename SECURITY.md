# Security Policy

## Threat Model & Architectural Boundaries

Fylune is a **browser-first** unofficial Telegram MTProto client built with `@mtcute/web`. The drive itself runs entirely in the browser: there is no Fylune database, account system, or telemetry endpoint. Public sharing and the REST API use an **optional, stateless relay** (`api/raw.ts`, served by Vercel or `server.mjs`) that does handle Bot Tokens and API keys; see [Public Sharing Relay](#public-sharing-relay) below.

### What stays local

- **Telegram API Credentials (`api_id`, `api_hash`)**: Entered by the user (or optionally baked into a self-hosted build via Vite env vars) and stored locally in IndexedDB (`fylune-vault`).
- **MTProto Authorization Keys & Session State**: Managed by `@mtcute/web` inside IndexedDB (`fylune-mtproto-session`).
- **Verification Codes & 2FA Cloud Passwords**: Used ephemerally in memory during the MTProto SRP handshake and never persisted or logged.

### Limitations of Browser-Based Persistence

Local persistence in IndexedDB **does not guarantee encryption or confidentiality** on a compromised or shared device:

1. **Same-Origin Scripts / XSS**: Any JavaScript executing on the same origin can read IndexedDB. Always self-host on a dedicated domain/origin. `vercel.json` and `server.mjs` ship a strict Content Security Policy (no inline or third-party scripts); keep it in place, and copy it if you serve `dist/` with another web server.
2. **Browser Extensions & Physical Access**: Privileged browser extensions or anyone with access to your unlocked OS profile can inspect IndexedDB or active memory.
3. **UI Lock Passcode**: Fylune's local passcode uses Web Crypto `PBKDF2-SHA256` (150,000 iterations, random 16-byte salt) to lock the user interface screen and unmount the dashboard. It is a **screen lock**, not full-disk encryption for IndexedDB.
4. **Session Strings**: Fylune never displays, exports, or transmits raw MTProto session strings.

## Public Sharing Relay

The relay turns Telegram messages into public `/s/...` share pages, `/cdn/...` direct links and the `/api/v1/files` REST API. It stores nothing, but it acts with a Telegram **Bot Token**, which can read, post and delete in every chat the bot belongs to. Treat it as server-side code that holds secrets.

### Bot Tokens inside links

- When users bring their own Bot Token, links carry it **encrypted** (AES-256-GCM) with `TELEGRAM_SEAL_SECRET`. Without that secret the relay refuses to create links or `fylune_k1.` API keys, because the token would otherwise be readable by anyone holding a link.
- Every token in a link is **scoped**: it opens only the chat and the exact message IDs that were shared. Changing the message number in a link returns `403`. Short links (`/s/p-...`) open one share post, and the relay then issues a token for just the files that post lists.
- Links created before scoping (v0.1.0) are still accepted so they keep working. They are unscoped and, if created without `TELEGRAM_SEAL_SECRET`, contain a readable Bot Token. Revoke them in **Settings → Public Hosting**, and if any were shared without the secret, regenerate the bot token in @BotFather.
- Changing `TELEGRAM_SEAL_SECRET` invalidates every existing link and `fylune_k1.` key.

### Server-wide Bot Token (`TELEGRAM_BOT_TOKEN`)

If you set `TELEGRAM_BOT_TOKEN` on the server, links carry no token and the relay serves **any message in any chat the server bot can read** to anyone who knows the chat and message IDs. Use it only for a bot that is a member of chats whose contents you intend to publish, and set `TELEGRAM_ALLOWED_CHAT_IDS` to those chats.

### Abuse and caching

- Every `/cdn/` request makes the bot call `forwardMessage` and `deleteMessage`. Floods can get the bot rate-limited or banned by Telegram. `server.mjs` limits relay requests per IP (`RELAY_RATE_LIMIT_PER_MINUTE`, default 600; set `TRUST_PROXY=1` behind one reverse proxy). On Vercel, add a rate-limit rule for `/cdn/*` and `/api/*` in the Vercel Firewall.
- `/cdn/` responses are cached as `public, immutable` for a year. Deleting a file in Telegram does not purge copies already cached by a CDN or browser; purge your CDN cache if a file must disappear immediately.
- Relay responses send `X-Robots-Tag: noindex`, share pages set `noindex`, and `robots.txt` disallows `/s/`, `/cdn/` and `/api/`.

### Session Revocation

Connecting Fylune creates a standard active device session on your Telegram account. You can revoke it at any time from:

- Fylune: **Account Menu → Disconnect account** or **Settings → Revoke & Disconnect** (calls `auth.logOut` and deletes local IndexedDB stores).
- Official Telegram Client: **Settings → Devices → Terminate Session**.

## Reporting a Vulnerability

If you discover a security issue (such as credential leakage, XSS vector, or session handling flaw):

1. **Do not** open a public GitHub issue with exploit details.
2. Report it privately via [GitHub Security Advisories](https://github.com/Ansh-Vortex/fylune/security/advisories/new) (`Security → Advisories → Report a vulnerability`).
3. Include reproduction steps, affected files/versions, and potential impact. We will acknowledge reports promptly and coordinate a fix before public disclosure.
