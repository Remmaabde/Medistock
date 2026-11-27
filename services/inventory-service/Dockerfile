# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN apk add --no-cache openssl bash && corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml tsconfig.json tsconfig.base.json turbo.json ./
COPY pnpm-lock.yaml* ./
COPY packages ./packages
COPY services/inventory-service/package.json ./services/inventory-service/package.json
RUN pnpm install --frozen-lockfile --filter @medistock/inventory-service...
COPY services/inventory-service ./services/inventory-service
RUN pnpm --filter @medistock/inventory-service^... build
RUN pnpm --filter @medistock/inventory-service prisma:generate
RUN pnpm --filter @medistock/inventory-service build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3004

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/services/inventory-service/package.json ./services/inventory-service/package.json
COPY --from=builder --chown=node:node /app/services/inventory-service/node_modules ./services/inventory-service/node_modules
COPY --from=builder --chown=node:node /app/services/inventory-service/dist ./services/inventory-service/dist
COPY --from=builder --chown=node:node /app/services/inventory-service/generated ./services/inventory-service/generated
COPY --from=builder --chown=node:node /app/services/inventory-service/prisma ./services/inventory-service/prisma

USER node
WORKDIR /app/services/inventory-service
EXPOSE 3004
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3   CMD wget -qO- http://127.0.0.1:3004/health || exit 1

CMD ["node", "dist/main.js"]
