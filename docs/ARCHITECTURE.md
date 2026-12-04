# Fylune Architecture

Fylune is structured around strict separation between **UI presentation**, **state management**, **local persistence**, and **Telegram MTProto protocol integration** — plus an optional zero-database Vercel CDN relay (`api/raw.ts`) for public media & binary hosting.

## Directory Layout

```text
src/
├── app/
│   ├── App.tsx                # Auth/Lock phase gate, lazy dashboard loading, ErrorBoundary
│   ├── ErrorBoundary.tsx      # Fault isolation without leaking state
│   └── ThemeProvider.tsx      # Light / Dark / System theme manager
├── components/
│   ├── BrandLogo.tsx          # Geometric mark and wordmark
│   └── ui/                    # Radix-backed accessible primitives (shadcn/ui style)
├── features/
│   ├── dashboard/             # Shell, collapsible sidebar, mobile drawer, profile menu
│   ├── files/                 # Demonstration file workspace, table/grid views, details panel
│   ├── lock/                  # Screen lock UI and PBKDF2 passcode setup dialog
│   ├── onboarding/            # Unofficial client disclosure, API credentials, QR & Phone auth
│   └── settings/              # Session inspector, lock policy, theme, local wipe controls
├── lib/
│   ├── crypto/passcode.ts     # Web Crypto PBKDF2-SHA256 hashing & constant-time verify
│   ├── storage/idb-vault.ts   # Typed IndexedDB KV vault (`fylune-vault`)
│   └── telegram/
│       ├── client-manager.ts  # Singleton TelegramClient lifecycle & connection events
│       ├── auth-service.ts    # QR auth, phone/code/2FA auth, restore, remote logOut
│       ├── profile-service.ts # Real Telegram profile & avatar ObjectURL hydration
│       └── errors.ts          # Telegram RPC error mapping
├── stores/
│   ├── useAuthStore.ts        # Auth state machine (`bootstrapping` -> `authenticated` | `locked` | ...)
│   └── useWorkspaceStore.ts   # File manager UI state (navigation, sort, filter, selection)
└── styles/
    └── globals.css            # Tailwind CSS v4 theme tokens and Geist fonts
```

## Authentication & Session State Machine

```text
bootstrapping
  ├─ no credentials or no cached self in IdbStorage ──▶ unauthenticated (OnboardingView)
  ├─ cached self + offline error                    ──▶ offline_recovery
  ├─ cached self + getMe() valid + lockState=true   ──▶ locked (LockScreen)
  └─ cached self + getMe() valid + lockState=false  ──▶ authenticated (DashboardLayout)
```

- **Protocol Transport**: `@mtcute/web` communicates directly with Telegram WebSocket endpoints (`wss://*.web.telegram.org/apiws`).
- **Two IndexedDB Databases**:
  1. `fylune-mtproto-session` — managed by `@mtcute/web` (`IdbStorage`) for MTProto auth keys, DC config, and peer cache.
  2. `fylune-vault` — managed by Fylune for user-supplied API credentials, session timestamps, PBKDF2 passcode hash/salt, lock state, and theme preference.
- **Zero Console Leakage**: `TelegramClient` is instantiated with `logLevel: 0` so protocol payloads and auth inputs are not printed to the browser console.

## Implemented Capabilities

- **Cross-Device Account Portability**: Active storage target choice and optional relay origin are stored inside your Telegram Saved Messages (`#fylune_account_v1`), while virtual folders and metadata (`#fylune_index_v1`) live in the selected storage target — signing in from any device, browser, or IP restores the entire workspace automatically.
- **File Manager Engine**: Dedicated `#fylune_index_v1` search + up to 1,000-item history scan, account- and target-scoped IndexedDB cache, universal OS ↔ Fylune clipboard (`Ctrl+C`, `Ctrl+X`, `Ctrl+V`), single-click preview/playback, and ZArchiver-style `fflate` archive browsing & compression.
- **Direct Media Links (`api/raw.ts`)**: Optionally streams channel/group media at `/cdn/:chatId/:msgId/:fileName` with HTTP 200 (`inline` disposition for `<img src>`/`<video src>`, or `?download=1` for direct downloads), alongside browser-only deep links (`#open=`, `#dl=`) and Data URL embeds (`<= 2 MB`).
