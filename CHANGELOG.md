# Changelog

All notable changes to **Fylune** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- Closing any dialog returns keyboard focus to the control that opened it (shared `Dialog` and `AlertDialog` components), instead of dropping it to the top of the page.
- Updated `@radix-ui/react-dialog` to 1.3.4.

## [0.2.0] - 2026-12-13

### Added
- **Full CRUD REST Storage API & OpenAPI 3.1 Schema (`/api/v1/files/:msgId` & `/api/v1/openapi.json`)**: Authenticated `GET` and `HEAD /api/v1/files/:msgId` downloads with HTTP `206` Byte Range streaming, `?download=1` attachment disposition, `?meta=1` JSON file inspection, `apiUrl` field in `201` upload responses, and live OpenAPI 3.1 specification at `GET /api/v1/openapi.json` routed across Vercel, Vite dev middleware, and `server.mjs`.
- **Transfer Queue Retry & Browser Tab Progress**: Failed or cancelled uploads, downloads, and ZIP archives retain one-click **Retry** / **Retry All** and dismiss actions (`useTransferStore`, `TransferQueueDrawer`), while active transfers stream live aggregate percentage & speed updates to the browser tab title (`document.title`) and restore it automatically on completion.
- **Developer Storage REST API (`/api/v1/files`)**: `POST /api/v1/files` (`multipart/form-data` & raw binary uploads, optional `folder_id` placement via `#fylune_folder:`) returning instant `cdnUrl`, `downloadUrl`, and `shareUrl`, plus `DELETE /api/v1/files/:messageId`, `fylune_k1.` scoped Bearer keys, `FYLUNE_API_KEY` server key support, and an interactive **Developer Storage API** card in Settings.
- **Published Short Link Manager**: Scan storage channels in **Settings → Public Hosting** to inspect, copy, open, and permanently revoke `#fylune_share_v1` short links (`/s/p-...`).
- **Docker 2 GB Bot API Profile**: Optional `telegram-bot-api` service under `docker-compose.yml` (`--profile full`) supporting public `/cdn/*` and `/s/*` streams up to 2 GB.
- **Automated Releases & Security**: Added multi-arch GHCR Docker publish workflow (`.github/workflows/release.yml`), CI Docker build check, CodeQL SAST scanning, `.gitattributes`, and unit tests for Telegram drive index helpers (`tests/drive-index.test.mjs`).

### Changed
- **`TELEGRAM_SEAL_SECRET` is now required** to create public links and `fylune_k1.` API keys from user-pasted Bot Tokens. The relay no longer issues readable (`b1.`) tokens.

### Fixed
- Public share pages show full file names on phones: the size moves under the name below 640 px, the actions column no longer takes the spare width, and names have a hover title.
- Accessibility: the login method switcher uses Radix Tabs (arrow keys, tab panels); focus returns to the button that opened the security disclosure; share-table sort buttons and onboarding footer links are at least 24 px tall.
- The login method tabs no longer cut off their labels on 320 px screens.

### Security
- Share links are scoped: each `/s/` and `/cdn/` token opens only the chat and message IDs it was created for, instead of every file the bot can read. Links created by v0.1.0 keep working; revoke them to retire their unscoped tokens.
- Added a Content-Security-Policy to `vercel.json` and `server.mjs`, moved the inline theme script to `public/theme-init.js`, and added HSTS behind HTTPS proxies.
- Added a per-IP relay rate limit to `server.mjs` (`RELAY_RATE_LIMIT_PER_MINUTE`, `TRUST_PROXY`).
- Share pages and relay responses are marked `noindex`; added `robots.txt`.
- Relay errors no longer echo internal exception messages.
- `SECURITY.md` now documents the relay's threat model.
- GitHub Actions in all workflows are pinned to commit SHAs (Dependabot keeps them updated); CI runs with a read-only token.

## [0.1.0] - 2026-12-04

### Added
- Direct browser-to-Telegram MTProto cloud workspace powered by `@mtcute/web` (`IdbStorage`, WebSockets, WebAssembly).
- Multi-target storage selector (Saved Messages, Channels, Supergroups, Groups, Chats) with `#fylune_index_v1` manifest sync and `#fylune_account_v1` cross-device account sync.
- Public GoFile-style multi-file & nested-folder share pages (`/s/...` and `/s/p-...`) with scannable QR codes, streamed `fflate` ZIP downloads, inline media/code/archive previews, and `/cdn/*` HTTP 206 Range streaming relay (`api/raw.ts` and `server.mjs`).
- Account-synced Telegram Bot Token setup with AES-256-GCM token sealing (`TELEGRAM_SEAL_SECRET`) and live bot channel admin checks.
- Built-in theater video player, image lightbox, audio player, PDF viewer, code editor, in-browser archive explorer/compressor, OS clipboard bridge, local `PBKDF2-SHA256` UI lock screen, and full Docker/Node self-hosting support.
