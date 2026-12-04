# Fylune

**Open-source, browser-first personal cloud storage powered by your Telegram account.**

> **Notice:** Fylune is an independent, **unofficial** Telegram MTProto client. It is not affiliated with, endorsed by, or maintained by Telegram FZ-LLC.
>
> **Open-Source Personal Cloud Drive:** Store, organize, stream, preview, and archive files directly inside your Telegram **Saved Messages**, **Channels**, **Groups**, or **Chats** — 100% browser-first with zero backend servers.

---

## Table of Contents

1. [Features](#features)
2. [Tech Stack](#tech-stack)
3. [Repository Structure](#repository-structure)
4. [Step 1 — Obtain Telegram API Credentials](#step-1--obtain-telegram-api-credentials)
5. [Step 2 — Run Locally on Your Computer](#step-2--run-locally-on-your-computer)
6. [Step 3 — Deploy on Vercel (1-to-1 Guide)](#step-3--deploy-on-vercel-1-to-1-guide)
7. [Other Static Hosting Options](#other-static-hosting-options)
8. [Troubleshooting](#troubleshooting)
9. [Security & Documentation](#security--documentation)

---

## Features

- **User-Selectable Telegram Storage Target (Synced Across Devices & IPs)**:
  - Choose **Saved Messages**, any **Channel**, **Supergroup**, **Group**, or **Direct Chat** on first sign-in — or create a new private storage channel in one click.
  - Your chosen storage target, folder structure, file metadata (`#fylune_index_v1`), and account preferences (`#fylune_account_v1` in Saved Messages) travel automatically with your Telegram account — log in from any device, browser, or IP address and your exact cloud drive restores immediately.
  - Switch storage targets anytime in **Settings → Telegram Storage Target** or from the sidebar switcher.
- **Full Cloud File Manager (ZArchiver-Inspired)**:
  - **One-Click Open & Play**: Click any video, photo, audio track, PDF, archive, or folder once to play/open immediately; click checkboxes or `Ctrl/Cmd + Click` to select/multi-select.
  - Upload single files, multiple files, or entire nested folders (drag-and-drop or file/folder picker) with live transfer progress, speed readout, and cancellation.
  - **Universal PC ↔ Fylune Clipboard (`Ctrl+C`, `Ctrl+X`, `Ctrl+V`)**: Copy files/screenshots on your PC and press `Ctrl+V` (or click **Paste**) in Fylune to upload immediately; copy single images or text/code files in Fylune (`Ctrl+C`) to sync them onto your OS clipboard.
  - Virtual folders, **Cut / Copy / Paste**, **Move to folder**, **Rename**, **Starred**, **Trash & Restore**, and **Permanent Telegram message deletion**.
  - **New Text / Code File** creator and **SHA-256 Checksum** verification inside Properties.
  - **Archive Explorer & Compressor (`fflate`)**: Browse `.zip` and `.gz` archives inline, preview files inside archives, extract single files or extract entire archives directly into your Telegram drive, and compress selected files/folders into `.zip`.
- **Direct Media & Share Links (`/cdn/...` + App Links)**:
  - Generate clean share links and public raw media URLs (`https://<your-site>/cdn/<chatId>/<msgId>/<fileName>`) for `<img src="...">`, `<video src="...">`, and direct file access via the optional Vercel Serverless endpoint ([api/raw.ts](api/raw.ts)).
  - Zero-server options included: Fylune direct `#open=` links, inline Data URL embeds (`<= 2 MB`), and Telegram channel links.
- **Integrated Media Viewers & Players**:
  - **Video Player**: Custom theater player with seek bar, speed control (`0.5x–2x`), volume, Picture-in-Picture, fullscreen, and keyboard shortcuts (`Space`, `Left`/`Right`, `M`, `F`).
  - **Photo Lightbox**: Zoom (`40%–350%`), mouse-wheel zoom, `90°` rotation, and prev/next gallery navigation.
  - **Audio Player**, **Inline PDF Viewer**, and **Code / Text Viewer & Editor** (save edits directly back to Telegram).
- **Telegram Auth & Local Session Lifecycle**:
  - Direct browser-to-Telegram MTProto (`@mtcute/web` WebSocket transport + `@mtcute/wasm`).
  - QR Code, International Phone + OTP, and 2FA cloud password authorization.
  - IndexedDB persistence (`IdbStorage`), Web Crypto `PBKDF2-SHA256` application lock, idle auto-lock, and remote `auth.logOut` revocation.
  - Command Palette (`Ctrl/Cmd + K`), Keyboard Shortcuts (`?`), and Light/Dark/System Geist themes.

---

## Tech Stack

- **Frontend**: React 19, Vite, TypeScript (strict mode)
- **Styling & UI**: Tailwind CSS v4, Radix UI primitives (`shadcn/ui` architecture), Lucide React, Motion, Sonner
- **State**: Zustand
- **Archives**: `fflate` (in-browser ZIP & GZIP inspection, extraction, and compression)
- **Telegram MTProto**: `@mtcute/web` (`IdbStorage`, `WebSocketTransport`, `WebCryptoProvider`, `@mtcute/wasm`)
- **Fonts**: `@fontsource-variable/geist` & `@fontsource-variable/geist-mono`
- **Package Manager**: `pnpm`

---

## Repository Structure

```text
.
├── api/
│   └── raw.ts                          # Optional Vercel CDN relay for zero-redirect /cdn/* hosting
├── docs/
│   └── ARCHITECTURE.md                 # State machine, transport, and storage design
├── public/
│   └── favicon.svg                     # Monochrome Fylune geometric icon
├── src/
│   ├── app/
│   │   ├── App.tsx                     # Root auth/lock router & MotionConfig wrapper
│   │   ├── ErrorBoundary.tsx           # Fault isolation boundary
│   │   ├── ThemeProvider.tsx           # Light/Dark/System theme state + sync
│   │   └── useTheme.ts                 # Theme context hook
│   ├── components/
│   │   ├── BrandLogo.tsx               # Geometric mark & wordmark
│   │   └── ui/                         # Accessible Radix-backed UI primitives
│   │       ├── alert-dialog.tsx
│   │       ├── avatar.tsx
│   │       ├── badge.tsx
│   │       ├── button.tsx
│   │       ├── checkbox.tsx
│   │       ├── context-menu.tsx
│   │       ├── dialog.tsx
│   │       ├── dropdown-menu.tsx
│   │       ├── input.tsx
│   │       ├── kbd.tsx
│   │       ├── select.tsx
│   │       ├── separator.tsx
│   │       ├── skeleton.tsx
│   │       ├── switch.tsx
│   │       ├── tabs.tsx
│   │       ├── toaster.tsx
│   │       └── tooltip.tsx
│   ├── features/
│   │   ├── dashboard/
│   │   │   ├── CommandPalette.tsx      # Cmd/Ctrl+K global command & file search
│   │   │   ├── DashboardLayout.tsx     # Responsive shell, header, idle auto-lock
│   │   │   ├── KeyboardShortcutsDialog.tsx
│   │   │   ├── MobileSidebarSheet.tsx  # Mobile navigation drawer
│   │   │   ├── Sidebar.tsx             # Collapsible nav + New menu + profile footer
│   │   │   └── UserProfileMenu.tsx     # Real Telegram avatar, status, Lock/Disconnect
│   │   ├── files/
│   │   │   ├── dialogs/
│   │   │   │   └── FileActionDialogs.tsx  # New folder/file, rename, move, ZIP, delete
│   │   │   ├── FileDetailsPanel.tsx    # Properties, metadata & SHA-256 checksum
│   │   │   ├── FileEmptyState.tsx      # Contextual empty states
│   │   │   ├── FileGrid.tsx            # Card grid with Telegram thumbnails
│   │   │   ├── FileIcon.tsx            # File-type icon mapping
│   │   │   ├── FileItemMenu.tsx        # Shared context + dropdown action menu
│   │   │   ├── FileSkeleton.tsx        # List & grid skeleton loaders
│   │   │   ├── FileTable.tsx           # Sortable table layout with multi-select
│   │   │   ├── FileWorkspace.tsx       # Breadcrumbs, search, upload, cut/copy/paste
│   │   │   └── types.ts                # DriveItem, MIME & category helpers
│   │   ├── hosting/
│   │   │   └── HostLinkDialog.tsx      # Direct CDN links, HTML snippets, Data URIs
│   │   ├── lock/
│   │   │   ├── LockScreen.tsx          # Screen lock UI + PBKDF2 unlock
│   │   │   └── SetPasscodeDialog.tsx   # Passcode setup & update dialog
│   │   ├── onboarding/
│   │   │   ├── ApiCredentialsPanel.tsx # API ID/Hash form + my.telegram.org guide
│   │   │   ├── OnboardingView.tsx      # Local runtime checks & connection card
│   │   │   ├── PhoneAuthFlow.tsx       # Phone + OTP + Resend + 2FA flow
│   │   │   ├── QrAuthFlow.tsx          # Live QR SVG + countdown + 2FA flow
│   │   │   └── SecurityDisclosureModal.tsx
│   │   ├── settings/
│   │   │   └── SettingsView.tsx        # Storage target, session, lock, theme, wipe
│   │   ├── storage/
│   │   │   └── StorageTargetDialog.tsx # Saved Messages / Channel / Group / Chat picker
│   │   ├── transfers/
│   │   │   └── TransferQueueDrawer.tsx # Live upload, download & ZIP progress drawer
│   │   └── viewer/
│   │       ├── ArchiveExplorer.tsx     # ZArchiver-style ZIP/GZ browser & extractor
│   │       ├── AudioPlayer.tsx         # Integrated audio player
│   │       ├── FileViewerModal.tsx     # Unified media/file preview modal
│   │       ├── ImageLightbox.tsx       # Zoomable & rotatable photo viewer
│   │       ├── PdfViewer.tsx           # Inline PDF reader
│   │       ├── TextCodeViewer.tsx      # Code/text viewer & Telegram editor
│   │       └── VideoPlayer.tsx         # Integrated theater video player
│   ├── lib/
│   │   ├── crypto/
│   │   │   ├── checksum.ts             # Web Crypto SHA-256 file hashing
│   │   │   └── passcode.ts             # Web Crypto PBKDF2-SHA256 hash & verify
│   │   ├── files/
│   │   │   ├── archive-utils.ts        # fflate ZIP/GZIP parser & builder
│   │   │   ├── clipboard-utils.ts      # OS <-> Fylune image/text/file clipboard sync
│   │   │   └── hosting-utils.ts        # /cdn/* link builder, relay health check, Data URI
│   │   ├── storage/idb-vault.ts        # Typed IndexedDB KV vault (`fylune-vault`)
│   │   ├── telegram/
│   │   │   ├── account-config-service.ts # Cross-device Saved Messages config sync
│   │   │   ├── auth-service.ts         # QR, Phone, 2FA, restore & remote logOut
│   │   │   ├── client-manager.ts       # Singleton TelegramClient & IdbStorage
│   │   │   ├── drive-service.ts        # History sync, manifest index, upload/download
│   │   │   ├── errors.ts               # Telegram RPC & WebSocket error mapping
│   │   │   ├── profile-service.ts      # User profile & avatar ObjectURL loader
│   │   │   └── storage-target-service.ts # Dialog enumeration & channel creation
│   │   └── utils.ts                    # Classname, byte & date formatting helpers
│   ├── stores/
│   │   ├── useAuthStore.ts             # Auth, lock & storage target state
│   │   ├── useTransferStore.ts         # Active & completed transfer queue
│   │   └── useWorkspaceStore.ts        # Drive items, clipboard, dialogs & viewers
│   ├── styles/globals.css              # Tailwind v4 tokens, Geist fonts, animations
│   ├── main.tsx                        # React mount entry
│   └── vite-env.d.ts                   # Vite env var typings
├── .env.example                        # Optional build-time credential template
├── .gitignore
├── CONTRIBUTING.md
├── eslint.config.js
├── index.html
├── LICENSE                             # MIT License
├── package.json
├── pnpm-lock.yaml
├── README.md
├── SECURITY.md
├── tsconfig.app.json
├── tsconfig.json
├── tsconfig.node.json
├── vercel.json                         # Vercel Vite config, SPA rewrite & headers
└── vite.config.ts
```

---

## Step 1 — Obtain Telegram API Credentials

Every Telegram MTProto client requires an `api_id` and `api_hash` registered under a Telegram account:

1. Open [https://my.telegram.org/apps](https://my.telegram.org/apps) in your browser.
2. Sign in with your Telegram phone number and enter the confirmation code sent to your Telegram app.
3. Click **API development tools**.
4. If prompted to create a new application, fill out the form:
   - **App title**: e.g. `Fylune Personal`
   - **Short name**: e.g. `fylunepersonal` (letters/numbers only)
   - **URL**: leave blank or enter your self-hosted URL
   - **Platform**: `Web` or `Desktop`
   - **Description**: e.g. `Personal browser cloud storage client`
5. Click **Create application** and copy:
   - **App api_id** (numeric, e.g. `12345678`)
   - **App api_hash** (32-character hex string)

> Keep your `api_hash` private. Do not commit `.env.local` or real credentials into Git.

---

## Step 2 — Run Locally on Your Computer

### Prerequisites

- **Node.js** `>= 20` (tested on `v22.17.1`)
- **pnpm** `>= 10` (`corepack enable` or `npm i -g pnpm`)

### Commands

```bash
# 1. Clone the repository
git clone https://github.com/Ansh-Vortex/fylune.git
cd fylune

# 2. Install dependencies
pnpm install

# 3. (Optional) Pre-fill your API credentials for local/private builds
cp .env.example .env.local
# Edit .env.local and fill VITE_TELEGRAM_API_ID and VITE_TELEGRAM_API_HASH

# 4. Start the development server
pnpm dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

### Verification & Production Build

```bash
pnpm typecheck   # Strict TypeScript check (tsc -b --noEmit)
pnpm lint        # ESLint type-checked rules
pnpm build       # Production static bundle in dist/
pnpm preview     # Serve dist/ locally to verify production build
```

---

## Step 3 — Deploy on Vercel (1-to-1 Guide)

Fylune includes [vercel.json](vercel.json) with SPA fallback rewrites and baseline security headers. Follow these exact steps to host your own copy on Vercel:

### 1. Push the repository to GitHub

Fork or clone [`Ansh-Vortex/fylune`](https://github.com/Ansh-Vortex/fylune) so `package.json`, `pnpm-lock.yaml`, `vercel.json`, and `vite.config.ts` are in your repository root (or inside a subfolder if you organize a monorepo).

### 2. Import the project in Vercel

1. Sign in at [https://vercel.com](https://vercel.com) and click **Add New… → Project**.
2. Select your `fylune` Git repository and click **Import**.

### 3. Fill out the Vercel **Configure Project** fields

Fill each field in the Vercel UI exactly as shown below:

| Vercel Setting | Exact Value to Enter | Notes |
| --- | --- | --- |
| **Project Name** | `fylune` (or your preferred name) | Becomes `<name>.vercel.app` |
| **Framework Preset** | `Vite` | Auto-detected via `vercel.json` |
| **Root Directory** | `./` | If this app lives inside a subfolder like `Website`, click **Edit** and select `Website` |
| **Build Command** | `pnpm build` | Override toggle ON if not auto-populated |
| **Output Directory** | `dist` | Matches Vite default output |
| **Install Command** | `pnpm install` | Uses `pnpm-lock.yaml` |
| **Node.js Version** | `22.x` (or `20.x`) | Project Settings → General → Node.js Version |

### 4. Configure **Environment Variables** (Choose Option A or Option B)

Open the **Environment Variables** section before clicking **Deploy**:

#### Option A — Private Personal Deployment (Pre-configured for your use across devices)

Add these three variables (select **Production** and **Preview**):

| Key (`NAME`) | Value (`VALUE`) | Notes |
| --- | --- | --- |
| `VITE_TELEGRAM_API_ID` | `12345678` | Replace with your numeric `App api_id` from Step 1 |
| `VITE_TELEGRAM_API_HASH` | `0123456789abcdef0123456789abcdef` | Replace with your 32-char `App api_hash` from Step 1 |
| `VITE_TELEGRAM_TEST_MODE` | `false` | Keep `false` for normal Telegram accounts |

> **Important:** Vite embeds `VITE_*` variables into the client bundle at build time. Only use Option A for a personal deployment where you want your own `api_id` / `api_hash` pre-filled.

#### Option B — Shared / Multi-User Deployment (No embedded credentials)

Leave all `VITE_TELEGRAM_*` environment variables **blank / unset**. Every visitor will enter their own `api_id` and `api_hash` directly in the browser, stored only in their browser's IndexedDB.

#### Option C — Enable Public CDN Media Links (`/cdn/...` for `<img src>`, `<video src>`, and silent background downloads)

If you want **Share link** to serve raw files in the background (so `Download` buttons start downloading without opening the Fylune webpage, and `<img>` / `<video>` tags work externally):

1. Create a Telegram bot via [@BotFather](https://t.me/BotFather) and copy its **Bot Token**.
2. Add that bot as an **Administrator** of the Telegram **Channel** or **Group** you use for Fylune storage (note: Telegram bots cannot read private *Saved Messages*).
3. Add the variables below either in **`.env.local`** (works locally in `pnpm dev` / `pnpm preview` too via Vite middleware) or in **Vercel → Settings → Environment Variables**:

| Key (`NAME`) | Value (`VALUE`) | Required? | Notes |
| --- | --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | `123456:ABC-DEF...` | Yes (for CDN URLs) | Kept server-side inside [api/raw.ts](api/raw.ts); never exposed to the browser |
| `TELEGRAM_CACHE_CHAT_ID` | `-1001234567890` | Optional | Separate private log channel so temporary forwards stay hidden from your main storage channel |
| `TELEGRAM_BOT_API_URL` | `https://your-bot-api.example.com` | Optional | Self-hosted Telegram Bot API server to raise the CDN limit from `20 MB` up to `2 GB` |

### 5. Deploy & Verify

1. Click **Deploy** and wait ~30–60 seconds for `pnpm build` to finish.
2. Open your deployed `https://<your-project>.vercel.app` URL.
3. Confirm the **Local Browser Client** capabilities (`WebAssembly`, `IndexedDB`, `WebCrypto`) show green checkmarks.
4. Make sure **Test DC mode** is **OFF** when signing in with a real Telegram account (QR Code or International Phone Number).
5. Verify your session persists across page reloads, and test **Lock application** and **Disconnect account** in the bottom-left profile menu.

---

## Other Static Hosting Options

Because `pnpm build` generates pure static files in `dist/`, you can deploy anywhere without a backend:

- **Cloudflare Pages**:
  - Build command: `pnpm build`
  - Build output directory: `dist`
  - Add `NODE_VERSION=22` (and optional `VITE_TELEGRAM_*` vars) in Environment Variables.
- **Netlify**:
  - Build command: `pnpm build`
  - Publish directory: `dist`
  - Add a `_redirects` rule `/* /index.html 200` if using subpaths.
- **Nginx / Caddy (Self-Hosted VPS)**:
  - Copy `dist/` to your web root, enable HTTPS, serve `.wasm` with `application/wasm`, and configure fallback to `/index.html`.
  - Recommended Content Security Policy (CSP) header:
    ```text
    Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' wss://*.web.telegram.org; frame-ancestors 'none';
    ```

---

## Troubleshooting

- **"Unable to reach Telegram WebSocket servers"**:
  - Check whether **Test DC mode** is accidentally turned **ON** while using a real phone number (Test DC only works with test numbers like `+9996621234` and code `22222`).
  - Ensure your network, ISP, VPN, corporate firewall, or browser extension is not blocking WebSocket connections to `wss://*.web.telegram.org`.
- **`API_ID_INVALID` error**:
  - Double-check that `API ID` is the numeric `App api_id` and `API Hash` is the exact 32-character hex string from [my.telegram.org/apps](https://my.telegram.org/apps).
- **Session reset or locked out of local passcode**:
  - Click **Disconnect & clear local session** on the Lock Screen (or clear site data / IndexedDB in browser DevTools).

---

## Security & Documentation

- [GitHub Repository](https://github.com/Ansh-Vortex/fylune) — Maintained by [@Ansh-Vortex](https://github.com/Ansh-Vortex)
- [Architecture Guide](docs/ARCHITECTURE.md) — Auth state machine, MTProto client lifecycle, and IndexedDB layout
- [Security Policy & Threat Model](SECURITY.md) — Browser persistence boundaries and vulnerability reporting
- [Contributing Guide](CONTRIBUTING.md) — Development standards and pull request checklist
- [License (MIT)](LICENSE)
