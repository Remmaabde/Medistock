# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN apk add --no-cache openssl bash && corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml tsconfig.json tsconfig.base.json turbo.json ./
COPY pnpm-lock.yaml* ./
COPY packages ./packages
COPY services/notification-service/package.json ./services/notification-service/package.json
RUN pnpm install --frozen-lockfile --filter @medistock/notification-service...
COPY services/notification-service ./services/notification-service
RUN pnpm --filter @medistock/notification-service^... build
RUN pnpm --filter @medistock/notification-service prisma:generate
RUN pnpm --filter @medistock/notification-service build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3007

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/services/notification-service/package.json ./services/notification-service/package.json
COPY --from=builder --chown=node:node /app/services/notification-service/node_modules ./services/notification-service/node_modules
COPY --from=builder --chown=node:node /app/services/notification-service/dist ./services/notification-service/dist
COPY --from=builder --chown=node:node /app/services/notification-service/generated ./services/notification-service/generated
COPY --from=builder --chown=node:node /app/services/notification-service/prisma ./services/notification-service/prisma

USER node
WORKDIR /app/services/notification-service
EXPOSE 3007
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3   CMD wget -qO- http://127.0.0.1:3007/health || exit 1

CMD ["node", "dist/main.js"]
