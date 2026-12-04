FROM --platform=$BUILDPLATFORM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# Optional build-time credentials for personal deployments
ARG VITE_TELEGRAM_API_ID=
ARG VITE_TELEGRAM_API_HASH=
ARG VITE_TELEGRAM_TEST_MODE=false
ENV VITE_TELEGRAM_API_ID=${VITE_TELEGRAM_API_ID}
ENV VITE_TELEGRAM_API_HASH=${VITE_TELEGRAM_API_HASH}
ENV VITE_TELEGRAM_TEST_MODE=${VITE_TELEGRAM_TEST_MODE}

RUN pnpm build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

COPY --from=builder /app/package.json ./
COPY --from=builder /app/server.mjs ./
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/raw?health=1 >/dev/null || exit 1

CMD ["node", "server.mjs"]
