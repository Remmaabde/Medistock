# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN apk add --no-cache openssl bash && corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml tsconfig.json tsconfig.base.json turbo.json ./
COPY pnpm-lock.yaml* ./
COPY packages ./packages
COPY services/catalog-service/package.json ./services/catalog-service/package.json
RUN pnpm install --frozen-lockfile --filter @medistock/catalog-service...
COPY services/catalog-service ./services/catalog-service
RUN pnpm --filter @medistock/catalog-service^... build
RUN pnpm --filter @medistock/catalog-service prisma:generate
RUN pnpm --filter @medistock/catalog-service build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3003

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/services/catalog-service/package.json ./services/catalog-service/package.json
COPY --from=builder --chown=node:node /app/services/catalog-service/node_modules ./services/catalog-service/node_modules
COPY --from=builder --chown=node:node /app/services/catalog-service/dist ./services/catalog-service/dist
COPY --from=builder --chown=node:node /app/services/catalog-service/generated ./services/catalog-service/generated
COPY --from=builder --chown=node:node /app/services/catalog-service/prisma ./services/catalog-service/prisma

USER node
WORKDIR /app/services/catalog-service
EXPOSE 3003
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3   CMD wget -qO- http://127.0.0.1:3003/health || exit 1

CMD ["node", "dist/main.js"]
