<div align="center">

<a href="https://github.com/Ansh-Vortex/fylune">
  <img src="public/favicon.svg" alt="Fylune Logo" width="84" height="84" />
</a>

<h1>Fylune</h1>

<p>
  <strong>Open-source, browser-first personal cloud drive powered directly by your Telegram account.</strong>
</p>

<p>
  Store, organize, stream, preview, archive, and host files directly inside your Telegram <strong>Saved Messages</strong>, <strong>Channels</strong>, <strong>Groups</strong>, or <strong>Chats</strong> — zero backend database required.
</p>

<p>
  <a href="package.json"><img src="https://img.shields.io/badge/Release-v0.1.0-18181b?style=for-the-badge&logo=github&logoColor=white" alt="Release v0.1.0" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-18181b?style=for-the-badge" alt="MIT License" /></a>
  <a href="docs/ARCHITECTURE.md"><img src="https://img.shields.io/badge/MTProto-Direct_Browser-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Direct Browser MTProto" /></a>
  <a href="docs/ARCHITECTURE.md"><img src="https://img.shields.io/badge/Database-Zero_Backend-10B981?style=for-the-badge" alt="Zero Backend Database" /></a>
  <a href="tsconfig.app.json"><img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript Strict" /></a>
</p>

<p>
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FAnsh-Vortex%2Ffylune">
    <img src="https://vercel.com/button" alt="Deploy with Vercel" />
  </a>
</p>

<p>
  <a href="#showcase">Showcase</a> •
  <a href="#features">Features</a> •
  <a href="#languages--technologies-used">Tech Stack</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#deploy-on-vercel">Deploy on Vercel</a> •
  <a href="#star-history">Star History</a> •
  <a href="#security--license">Security &amp; License</a>
</p>

<br />

<img src="docs/media/showcase-workspace-dark.png" alt="Fylune Cloud Drive — Dark Workspace & SHA-256 Properties Inspector" width="100%" />

</div>

---

> [!NOTE]
> **Independent Unofficial Client:** Fylune is an open-source Telegram MTProto client built with `@mtcute/web` and `@mtcute/wasm`. It is **not** affiliated with, endorsed by, or maintained by Telegram FZ-LLC. All MTProto credentials, sessions, and indexed metadata remain on your device and inside your Telegram account.

---

## Showcase

### Interactive Video Walkthroughs

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Workspace, Theater Video, Lightbox Zoom &amp; ZIP Explorer</strong><br /><br />
      <a href="docs/media/demo-workspace-and-viewer.mp4">
        <img src="docs/media/demo-workspace-and-viewer.gif" alt="Fylune workspace browsing, video playback, image lightbox zoom, and ZIP archive explorer demo" width="100%" />
      </a>
      <br /><br />
      <a href="docs/media/demo-workspace-and-viewer.mp4">Download / Watch HD MP4 (1280&times;800)</a>
    </td>
    <td width="50%" align="center">
      <strong>Command Palette (Ctrl+K), Code Viewer, SHA-256 &amp; Theme Switch</strong><br /><br />
      <a href="docs/media/demo-command-code-and-theme.mp4">
        <img src="docs/media/demo-command-code-and-theme.gif" alt="Fylune command palette, code editor, SHA-256 verification, and dark-to-light theme toggle demo" width="100%" />
      </a>
      <br /><br />
      <a href="docs/media/demo-command-code-and-theme.mp4">Download / Watch HD MP4 (1280&times;800)</a>
    </td>
  </tr>
</table>

### Screenshots Gallery

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Dark Workspace &amp; SHA-256 Inspector</strong><br /><br />
      <a href="docs/media/showcase-workspace-dark.png">
        <img src="docs/media/showcase-workspace-dark.png" alt="Dark mode workspace with Properties panel and computed SHA-256 hash" width="100%" />
      </a>
    </td>
    <td width="50%" align="center">
      <strong>Light Grid View &amp; Live Transfer Queue</strong><br /><br />
      <a href="docs/media/showcase-grid-light.png">
        <img src="docs/media/showcase-grid-light.png" alt="Light mode grid view with rendered thumbnails and active transfer queue" width="100%" />
      </a>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>In-Browser ZIP / GZ Archive Explorer</strong><br /><br />
      <a href="docs/media/showcase-archive-dark.png">
        <img src="docs/media/showcase-archive-dark.png" alt="In-browser fflate archive inspector with one-click cloud extraction" width="100%" />
      </a>
    </td>
    <td width="50%" align="center">
      <strong>Global Command Palette (Ctrl+K)</strong><br /><br />
      <a href="docs/media/showcase-command-dark.png">
        <img src="docs/media/showcase-command-dark.png" alt="Keyboard-first command palette searching cloud drive files" width="100%" />
      </a>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <strong>Public Multi-File Share Portal (GoFile-Style <code>/s/...</code> — Zero Login Required for Visitors)</strong><br /><br />
      <a href="docs/media/showcase-public-share.png">
        <img src="docs/media/showcase-public-share.png" alt="Public multi-file GoFile-style share page showing file count, total size, inline previews, and Download All ZIP" width="88%" />
      </a>
    </td>
  </tr>
</table>

---

## Languages & Technologies Used

<div align="center">

<p>
  <img src="https://img.shields.io/badge/TypeScript_5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite_8-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/WebAssembly-654FF0?style=for-the-badge&logo=webassembly&logoColor=white" alt="WebAssembly" />
  <img src="https://img.shields.io/badge/Telegram_MTProto-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Telegram MTProto" />
  <img src="https://img.shields.io/badge/Radix_UI-161618?style=for-the-badge&logo=radixui&logoColor=white" alt="Radix UI" />
  <img src="https://img.shields.io/badge/Zustand_5-443E38?style=for-the-badge&logo=react&logoColor=white" alt="Zustand" />
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/Vercel_Serverless-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
  <img src="https://img.shields.io/badge/pnpm_10-F69220?style=for-the-badge&logo=pnpm&logoColor=white" alt="pnpm" />
  <img src="https://img.shields.io/badge/ESLint_10-4B32C3?style=for-the-badge&logo=eslint&logoColor=white" alt="ESLint" />
</p>

</div>

| Layer | Technologies | Role |
| --- | --- | --- |
| **Core & Language** | TypeScript `~5.9`, React `19`, Vite `8` | Strict type safety, React concurrent UI, production bundling |
| **Styling & Design** | Tailwind CSS `v4`, Geist & Geist Mono Fonts, `motion`, `lucide-react` | Monochrome minimalist chrome, crisp motion transitions, semantic file-type icons |
| **UI Primitives** | Radix UI (`Dialog`, `AlertDialog`, `DropdownMenu`, `ContextMenu`, `Select`, `Tabs`, `Switch`, `Tooltip`, `Checkbox`) | Accessible keyboard navigation, portals, screen-reader semantics |
| **State & Persistence** | Zustand `5`, IndexedDB (`fylune-vault` & `fylune-media-cache`) | Client workspace state, persistent LRU offline media cache |
| **Telegram Transport** | `@mtcute/web` (`IdbStorage`, `WebSocketTransport`, `WebCryptoProvider`, `@mtcute/wasm`) | Direct browser-to-Telegram MTProto encryption & streaming without a proxy |
| **Archives & Security** | `fflate`, Web Crypto API (`PBKDF2-SHA256`, `SHA-256`), `qrcode` | In-browser ZIP/GZIP explorer & compressor, local lock screen, file integrity verification |
| **Optional CDN Relay** | Vercel Serverless Function ([`api/raw.ts`](api/raw.ts)) | HTTP `200`/`206` Byte-Range streaming relay at `/cdn/:chatId/:msgId/:fileName` |

---

## Features

### Cloud Storage & Multi-Device Sync
- **Any Telegram Destination**: Use **Saved Messages**, an existing **Channel**, **Supergroup**, **Group**, or **Direct Chat** — or spin up a new private storage channel in one click.
- **Account-Scoped Sync**: Your drive index (`#fylune_index_v1`) and storage target preference (`#fylune_account_v1` in Saved Messages) travel automatically with your Telegram account across any browser, device, or IP.
- **Persistent Offline Cache**: Downloaded previews and files cache cleanly inside IndexedDB (`fylune-media-cache`) with LRU eviction and one-click clear in Settings.

### File Workspace
- **Single-Click Open & Multi-Select**: Single-click plays or previews immediately; click checkboxes or use `Ctrl/Cmd + Click` to toggle items and `Shift + Click` for range selection.
- **Full Directory Operations**: Virtual folders, drag-and-drop nested folder uploads, cut/copy/paste (`copyFolderRecursive` with metadata preservation), move-to-folder, rename, starring, notes/descriptions, trash & restore, and permanent Telegram deletion.
- **Universal OS <-> Fylune Clipboard**: Copy screenshots, files, or text snippets from your OS and paste straight into Fylune (`Ctrl/Cmd + V`), or copy drive images/code (`Ctrl/Cmd + C`) back onto your OS clipboard.
- **Archive Explorer & Compressor (`fflate`)**: Inspect `.zip` and `.gz` archives inline, preview entries, extract single items or whole archives into Telegram folders, and compress selections to `.zip`.
- **File Integrity & Hosting**: Compute **SHA-256 checksums** in the Details inspector and generate Fylune deep links (`#open=`, `#dl=`), inline Data URIs (`<= 2 MB`), or `/cdn/*` direct URLs.
- **Public Multi-File Share Pages (`/s/...` & `/s/p-...`, Zero Login for Recipients)**: Share **1 file, multiple selected files, or entire nested folders** as one clean transfer page displaying bundle title, file count, total size, inline previews, per-file downloads, scannable **QR Codes**, optional channel-backed **`/s/p-...` short links**, live bot channel admin checks, and **streamed ZIP downloads** (`Download All` / `Download Selected (.zip)`) without requiring visitors to sign into Telegram.
- **Developer Storage REST API (`/api/v1/files`)**: Generate scoped `fylune_k1.` API keys directly inside **Settings → Developer Storage API** (or configure `FYLUNE_API_KEY` on self-hosted servers) to upload videos, images, or archives programmatically via `POST /api/v1/files` (`multipart/form-data` or raw binary, optional `folder_id` placement via `#fylune_folder:`), receive instant `/cdn/*` & `/s/...` URLs, and delete via `DELETE /api/v1/files/:messageId`. Uploaded files sync straight into your Fylune workspace automatically.

### Built-In Viewers & Players
- **Theater Video Player**: Seek bar, playback speed (`0.5x–2x`), volume, Picture-in-Picture, fullscreen, codec fallback notice, and media hotkeys.
- **Image Lightbox**: Smooth pan-and-zoom (`40%–350%`), wheel zoom, `90°` rotation, and gallery navigation (`Alt + Left / Right`).
- **Audio Player, PDF Viewer, & Code Editor**: Play audio inline with looping, inspect PDFs natively, and edit text/code files with direct save-back to Telegram.

### BYOK Multi-Gateway AI Workspace
- **10 Built-In Gateways + Custom Wire Protocols**: Connect directly from the browser using your own API keys (or zero keys locally) across **OpenAI**, **Anthropic Claude**, **Google Gemini**, **OpenRouter**, **Groq**, **Mistral AI**, **DeepSeek**, **xAI (Grok)**, **Ollama Local** (`http://localhost:11434`), and **Custom / 3rd-Party** endpoints (LM Studio, vLLM, LiteLLM, Cloudflare AI Gateway, Azure OpenAI) supporting OpenAI, Anthropic, and Gemini wire protocols plus custom HTTP headers JSON.
- **Live Model Discovery & Verification**: Fetch available models from `/models` or Ollama `/api/tags` directly in **Settings → BYOK AI Gateways**, select suggested models, and run `Save & Test Connection` with live latency readout.
- **Workspace AI Tools & `Ask AI` Drawer**: One-click **Summarize** (saved to item Notes) and **Smart Rename** in the Properties Inspector (`FileDetailsPanel`), plus an interactive **Ask AI** drawer inside `FileViewerModal` supporting text, code, images, PDFs, and Whisper/Gemini audio transcription. Keys stay local-first in IndexedDB (`fylune-vault`) and sync privately via Telegram Saved Messages (`#fylune_account_v1`).

### Security & Session Lifecycle
- **QR Code & Phone + 2FA Auth**: Authorize via live QR SVG scan or international phone code + Telegram cloud 2FA password.
- **PBKDF2-SHA256 UI Lock & Idle Auto-Lock**: Protect active tabs with a local passcode lock and configurable inactivity timer, plus full remote session revocation (`auth.logOut`).

### Keyboard Shortcuts Reference

| Shortcut | Action |
| --- | --- |
| `Click` | Open folder or play / preview file immediately |
| `Ctrl / Cmd + Click` | Toggle multi-select on item |
| `Shift + Click` | Select range between last anchor and target item |
| `Ctrl / Cmd + A` | Select all visible items in current view |
| `Ctrl / Cmd + C / X / V` | Copy, cut, or paste files (synced with OS clipboard) |
| `Delete` | Move selected items to Trash |
| `Alt + ArrowLeft / ArrowRight` | Switch to previous / next file inside the preview modal |
| `Ctrl / Cmd + K` | Open global Command Palette & quick file search |
| `Ctrl / Cmd + B` | Collapse or expand navigation sidebar |
| `/` | Focus workspace search input |
| `?` | Open Keyboard Shortcuts dialog |
| `Space` / `Esc` | Toggle selection / clear selection |

---

## Architecture

```mermaid
flowchart LR
  UI["React 19 UI (Tailwind v4 + Radix)"] --> Stores["Zustand Stores (Auth / Workspace / Transfer)"]
  Stores --> CryptoZip["fflate & Web Crypto (ZIP / GZIP / SHA-256 / PBKDF2)"]
  Stores --> IDB[("IndexedDB: fylune-vault & media-cache")]
  Stores --> MTCute["@mtcute/web (MTProto + @mtcute/wasm)"]
  MTCute <-->|WebSocket TLS| TG["Telegram Data Centers"]
  CDNClient["External /cdn/:chatId/:msgId/:fileName"] --> Relay["Vercel Serverless api/raw.ts (CSP: sandbox)"]
  Relay <-->|Telegram Bot API + Range 206| TG
```

Read the full state machine, transport lifecycle, and storage design in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Repository Structure

```text
.
├── .github/
│   └── workflows/                          # CI (tests + Docker), CodeQL security scan & GHCR releases
├── api/
│   └── raw.ts                              # Optional Vercel/Node CDN relay (/cdn/*, ?health, ?share)
├── docs/
│   ├── ARCHITECTURE.md                     # Auth state machine, transport & IndexedDB layout
│   └── media/                              # High-DPI showcase PNGs, HD MP4 walkthroughs & GIFs
├── public/
│   └── favicon.svg                         # Geometric monochrome brand icon
├── src/
│   ├── app/
│   │   ├── App.tsx                         # Root auth/lock router & MotionConfig wrapper
│   │   ├── ErrorBoundary.tsx               # Fault isolation boundary
│   │   ├── ThemeProvider.tsx               # Light/Dark/System theme state + sync
│   │   └── useTheme.ts                     # Theme hook
│   ├── components/
│   │   ├── BrandLogo.tsx                   # Geometric mark & wordmark
│   │   └── ui/                             # Radix-backed UI primitives (17 components)
│   ├── features/
│   │   ├── dashboard/                      # Sidebar, MobileSidebarSheet, CommandPalette, Shortcuts
│   │   ├── files/                          # FileWorkspace, FileTable, FileGrid, DetailsPanel, Dialogs
│   │   ├── hosting/                        # HostLinkDialog (multi-file bundles, /cdn/*) & PublicShareView (/s/*)
│   │   ├── lock/                           # LockScreen & SetPasscodeDialog (PBKDF2-SHA256)
│   │   ├── onboarding/                     # ApiCredentialsPanel, QR/Phone auth, SecurityDisclosure
│   │   ├── settings/                       # Storage target, BYOK AI gateways, Hosting & API keys, wipe
│   │   ├── storage/                        # StorageTargetDialog & channel creation
│   │   ├── transfers/                      # TransferQueueDrawer (upload/download/ZIP queue)
│   │   └── viewer/                         # VideoPlayer, AudioPlayer, Lightbox, PDF, Archive, Code, Ask AI
│   ├── lib/
│   │   ├── ai/                             # ai-gateway.ts (10 BYOK gateways, OpenAI/Anthropic/Gemini/Ollama)
│   │   ├── crypto/                         # checksum.ts (SHA-256) & passcode.ts (PBKDF2)
│   │   ├── files/                          # archive, clipboard, drag, hosting, media-cache, share-bundle
│   │   ├── storage/                        # idb-vault.ts (typed IndexedDB persistence)
│   │   └── telegram/                       # auth, drive-service, drive-index, client-manager, targets
│   ├── stores/                             # useAuthStore, useTransferStore, useWorkspaceStore
│   └── styles/globals.css                  # Tailwind v4 tokens & Geist variable typography
├── tests/
│   ├── ai-gateway.test.mjs                 # Unit tests for all BYOK gateways, audio/PDF/vision & validation
│   ├── drive-index.test.mjs                # Unit tests for #fylune_index_v1 & share post parsers
│   ├── raw.test.mjs                        # Unit tests for /api/raw (Range, CSP, sealing, short links)
│   └── share-bundle.test.mjs               # Unit tests for multi-file bundles, cycles & v1/v2 codecs
├── .env.example                            # Optional credential & relay template
├── CHANGELOG.md                            # Release history (Keep a Changelog)
├── CODE_OF_CONDUCT.md                      # Community standards & reporting guidelines
├── CONTRIBUTING.md                         # Contributor workflow & standards
├── Dockerfile                              # Multi-stage Node 22 Alpine self-hosting container
├── docker-compose.yml                      # One-command self-hosted Fylune + CDN relay stack
├── LICENSE                                 # MIT License
├── SECURITY.md                             # Security boundaries & vulnerability policy
├── server.mjs                              # Standalone Node HTTP server (dist/ + /api/raw + /cdn/*)
├── vercel.json                             # Vercel rewrites & sandbox CSP headers
└── vite.config.ts                          # Vite 8 build & local /api/raw dev middleware
```

---

## Quick Start

### 1. Obtain Telegram API Credentials

Every MTProto client needs an `api_id` and `api_hash` registered on a Telegram account:

1. Visit [https://my.telegram.org/apps](https://my.telegram.org/apps) and sign in with your phone number.
2. Open **API development tools** and create an app (`Web` or `Desktop`).
3. Copy your numeric **App api_id** and 32-character hex **App api_hash**.

> [!IMPORTANT]
> Never commit `.env.local` or real `api_hash` / `TELEGRAM_BOT_TOKEN` values to Git.

### 2. Run Locally

**Prerequisites:** Node.js `>= 20` (tested on `v22.17.1`) and `pnpm` `>= 10`.

```bash
# Clone the repository
git clone https://github.com/Ansh-Vortex/fylune.git
cd fylune

# Install dependencies
pnpm install

# (Optional) Pre-fill credentials or bot relay token for local testing
cp .env.example .env.local

# Start development server
pnpm dev
```

Open `http://localhost:5173`.

### 3. Build & Quality Checks

```bash
pnpm typecheck   # Strict TypeScript check (tsc -b --noEmit)
pnpm lint        # ESLint rules across the full codebase
pnpm test        # Unit tests (node --test tests/*.test.mjs)
pnpm build       # Production static bundle in dist/ & compiled dist-server/
pnpm preview     # Local preview server for dist/
```

---

## Deploy on Vercel

Fylune ships with [`vercel.json`](vercel.json) configured for SPA routing, `/cdn/:chatId/:msgId/:fileName` rewrites, and sandbox CSP headers.

1. Click **[Deploy with Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FAnsh-Vortex%2Ffylune)** or import [`Ansh-Vortex/fylune`](https://github.com/Ansh-Vortex/fylune) in the Vercel dashboard.
2. Confirm build settings (**Framework Preset**: `Vite`, **Install Command**: `pnpm install`, **Build Command**: `pnpm build`, **Output Directory**: `dist`, **Node.js**: `22.x`).
3. Configure **Environment Variables**:

| Variable | Visibility | Required | Description |
| --- | --- | --- | --- |
| `VITE_TELEGRAM_API_ID` | Build-time client | Optional | Pre-fills numeric Telegram API ID for private single-user deployments |
| `VITE_TELEGRAM_API_HASH` | Build-time client | Optional | Pre-fills 32-char Telegram API Hash for private deployments |
| `VITE_TELEGRAM_TEST_MODE` | Build-time client | Optional | Keep `false` for normal Telegram accounts |
| `TELEGRAM_BOT_TOKEN` | Server-only (`api/raw.ts`) | Optional | Server fallback Bot token — **not required** if users paste their Bot Token directly inside Fylune Settings/Share UI (saved synced to Telegram Saved Messages) |
| `TELEGRAM_SEAL_SECRET` | Server-only (`api/raw.ts`) | Optional | Secret key to AES-256-GCM encrypt site-saved Bot Tokens inside `/s/...` and `/cdn/...` URLs |
| `TELEGRAM_CACHE_CHAT_ID` | Server-only (`api/raw.ts`) | Optional | Separate private log channel so temporary relay forwards stay hidden |
| `TELEGRAM_BOT_API_URL` | Server-only (`api/raw.ts`) | Optional | Self-hosted Bot API base URL to raise file relay limit from `20 MB` to `2 GB` |
| `TELEGRAM_ALLOWED_CHAT_IDS` | Server-only (`api/raw.ts`) | Optional | Comma-separated allowlist of permitted chat IDs (`-100...`) |
| `FYLUNE_API_KEY` | Server-only (`api/raw.ts`) | Optional | Static Bearer API key for `POST` / `DELETE /api/v1/files` (not needed if using in-app `fylune_k1.` keys) |
| `TELEGRAM_DEFAULT_CHAT_ID` | Server-only (`api/raw.ts`) | Optional | Default destination channel/group ID when uploading with `FYLUNE_API_KEY` without an explicit `chat_id` |

> [!TIP]
> **Zero-Env Bot Setup:** You do not need to configure `TELEGRAM_BOT_TOKEN` in Vercel or Docker unless you want a server-wide fixed token. Signed-in users can paste their own `@BotFather` token directly in **Settings → Public Sharing & Bot Token** (or inside the **Share Link** dialog), and it automatically syncs to their Telegram **Saved Messages** (`#fylune_account_v1`) across all devices.

### Self-Hosting with Docker or Node.js (VPS / Coolify / Own Domain)

To host Fylune publicly on your own domain with full `/s/...` public multi-file share pages and `/cdn/...` direct streaming:

#### Option 1 — Prebuilt Docker Image (GHCR) or Docker Compose
```bash
# Standard self-hosted stack (static app + /api/raw CDN & /s/* share server)
cp .env.example .env.local
docker compose up -d --build

# Or unlock 2 GB public Bot API sharing (/cdn/* & /s/*) with the optional local-bot-api profile:
# Set TELEGRAM_API_ID, TELEGRAM_API_HASH, and TELEGRAM_BOT_API_URL=http://telegram-bot-api:8081 in .env
docker compose --profile full up -d
```

Tagged releases also publish multi-arch (`linux/amd64`, `linux/arm64`) images to `ghcr.io/ansh-vortex/fylune`.

#### Option 2 — Standalone Node.js Server
```bash
pnpm install
pnpm build
TELEGRAM_BOT_TOKEN=your_bot_token PORT=3000 pnpm start
```

Put Nginx or Caddy with HTTPS in front of port `3000`. Fylune automatically serves `dist/`, routes `/s/...` public share bundles without requiring login, and streams `/cdn/...` directly through `api/raw.ts`.

### Storage REST API Reference (`/api/v1/files`)

Mint a scoped `fylune_k1.` Bearer key in **Settings → Developer Storage API** (or configure `FYLUNE_API_KEY` + `TELEGRAM_BOT_TOKEN` + `TELEGRAM_DEFAULT_CHAT_ID` in your self-hosted `.env`).

```bash
# Upload a video/image/file directly into Fylune (optional folder_id places it inside that folder on sync)
curl -X POST "https://your-fylune-host/api/v1/files" \
  -H "Authorization: Bearer fylune_k1.<your_key>" \
  -F "file=@./demo.mp4" \
  -F "folder_id=fld-..."

# Delete a previously uploaded message
curl -X DELETE "https://your-fylune-host/api/v1/files/412" \
  -H "Authorization: Bearer fylune_k1.<your_key>"
```

- **Upload size limits:** Up to **50 MB** on standard Telegram Bot API relays (`server.mjs` / Docker), **2 GB** with `docker compose --profile full up -d` (`local-telegram-bot-api`), or **4.5 MB** per request on Vercel Serverless Functions.
- **Sync behavior:** Files uploaded through `/api/v1/files` automatically appear inside your Fylune Drive UI the next time you sync in the browser.

### Other Static Hosting Options (Cloudflare Pages, Netlify, Nginx/Caddy)

- **Cloudflare Pages / Netlify**: Run `pnpm build`, publish `dist/`, and configure SPA fallback (`/* /index.html 200`).
- **Nginx / Caddy**: Serve `dist/` over HTTPS with `.wasm` mapped to `application/wasm` and SPA fallback to `/index.html`:
  ```text
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' wss://*.web.telegram.org; frame-ancestors 'none';
  ```

### Troubleshooting Common Issues

- **"Unable to reach Telegram WebSocket servers"**: Ensure **Test DC mode** is **OFF** for real phone numbers, and check that firewalls/extensions are not blocking `wss://*.web.telegram.org`.
- **`API_ID_INVALID`**: Verify that `API ID` is numeric and `API Hash` matches the exact 32-character hex string from [my.telegram.org/apps](https://my.telegram.org/apps).
- **Locked out of local passcode**: Click **Disconnect & clear local session** on the Lock Screen or clear site IndexedDB storage in DevTools.

---

## Star History

<div align="center">

<a href="https://www.star-history.com/#Ansh-Vortex/fylune&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Ansh-Vortex/fylune&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=Ansh-Vortex/fylune&type=Date" />
   <img alt="Fylune GitHub Star History Chart" src="https://api.star-history.com/svg?repos=Ansh-Vortex/fylune&type=Date" width="760" />
 </picture>
</a>

</div>

---

## Security & License

- [Architecture Guide](docs/ARCHITECTURE.md) — MTProto session lifecycle, IndexedDB schema, and UI state flow
- [Security Policy](SECURITY.md) — Threat model, browser persistence boundaries, and vulnerability reporting
- [MIT License](LICENSE) — Copyright © 2026 [Ansh-Vortex](https://github.com/Ansh-Vortex) and Fylune Contributors
