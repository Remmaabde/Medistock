# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN apk add --no-cache openssl bash && corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml tsconfig.json tsconfig.base.json turbo.json ./
COPY pnpm-lock.yaml* ./
COPY packages ./packages
COPY services/tenant-service/package.json ./services/tenant-service/package.json
RUN pnpm install --frozen-lockfile --filter @medistock/tenant-service...
COPY services/tenant-service ./services/tenant-service
RUN pnpm --filter @medistock/tenant-service^... build
RUN pnpm --filter @medistock/tenant-service prisma:generate
RUN pnpm --filter @medistock/tenant-service build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3002

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/services/tenant-service/package.json ./services/tenant-service/package.json
COPY --from=builder --chown=node:node /app/services/tenant-service/node_modules ./services/tenant-service/node_modules
COPY --from=builder --chown=node:node /app/services/tenant-service/dist ./services/tenant-service/dist
COPY --from=builder --chown=node:node /app/services/tenant-service/generated ./services/tenant-service/generated
COPY --from=builder --chown=node:node /app/services/tenant-service/prisma ./services/tenant-service/prisma

USER node
WORKDIR /app/services/tenant-service
EXPOSE 3002
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3   CMD wget -qO- http://127.0.0.1:3002/health || exit 1

CMD ["node", "dist/main.js"]
