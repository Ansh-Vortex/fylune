# Contributing to Fylune

Thank you for contributing to Fylune. We aim to keep the codebase restrained, strictly typed, accessible, and free of unnecessary abstractions.

## Prerequisites

- **Node.js** 20+ (tested on v22)
- **pnpm** 10+

## Local Setup

```bash
git clone https://github.com/Ansh-Vortex/fylune.git
cd fylune
pnpm install
pnpm dev
```

## Quality Checks

Before opening a pull request, verify all checks pass with zero warnings:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## Engineering Guidelines

1. **Feature-Based Structure**: Keep domain UI inside `src/features/<feature>/`, shared primitives in `src/components/ui/`, and pure protocol/storage logic in `src/lib/`.
2. **Zero Database or Auth Backend**: Fylune must remain browser-first and self-hostable (static bundle plus optional stateless `/api/raw` relay in `api/raw.ts` and `server.mjs`). Do not introduce external databases, user accounts, or telemetry backends.
3. **Strict TypeScript**: Avoid `any`, unsafe type assertions, and unguarded indexed accesses.
4. **Sensitive Data Hygiene**: Never log `apiHash`, bot tokens, phone numbers, verification codes, 2FA passwords, or MTProto session keys to `console`, local storage, or network endpoints other than official Telegram DCs / configured Bot API hosts.
5. **Real Behavior Only**: Never fake uploads, downloads, deletions, or share links. Every action must execute against real Telegram storage or fail loudly with a clear error message.
6. **Visual Consistency**: Follow the monochromatic Geist design system in `src/styles/globals.css`. Avoid decorative gradients, glowing shadows, or cluttered cards.

## Pull Request Process

- Keep pull requests focused on a single concern.
- Include screenshots (both light and dark themes, desktop and mobile) for UI changes.
- Update documentation (`README.md`, `docs/ARCHITECTURE.md`, `SECURITY.md`) when behavior or architecture changes.
