# Changelog

All notable changes to **Fylune** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Published Short Link Manager**: Scan storage channels in **Settings → Public Hosting** to inspect, copy, open, and permanently revoke `#fylune_share_v1` short links (`/s/p-...`).
- **Docker 2 GB Bot API Profile**: Optional `telegram-bot-api` service under `docker-compose.yml` (`--profile full`) supporting public `/cdn/*` and `/s/*` streams up to 2 GB.
- **Automated Releases & Security**: Added multi-arch GHCR Docker publish workflow (`.github/workflows/release.yml`), CI Docker build check, CodeQL SAST scanning, `.gitattributes`, and unit tests for Telegram drive index helpers (`tests/drive-index.test.mjs`).

## [0.1.0] - 2026-12-04

### Added
- Direct browser-to-Telegram MTProto cloud workspace powered by `@mtcute/web` (`IdbStorage`, WebSockets, WebAssembly).
- Multi-target storage selector (Saved Messages, Channels, Supergroups, Groups, Chats) with `#fylune_index_v1` manifest sync and `#fylune_account_v1` cross-device account sync.
- Public GoFile-style multi-file & nested-folder share pages (`/s/...` and `/s/p-...`) with scannable QR codes, streamed `fflate` ZIP downloads, inline media/code/archive previews, and `/cdn/*` HTTP 206 Range streaming relay (`api/raw.ts` and `server.mjs`).
- Account-synced Telegram Bot Token setup with AES-256-GCM token sealing (`TELEGRAM_SEAL_SECRET`) and live bot channel admin checks.
- Built-in theater video player, image lightbox, audio player, PDF viewer, code editor, in-browser archive explorer/compressor, OS clipboard bridge, local `PBKDF2-SHA256` UI lock screen, and full Docker/Node self-hosting support.
