# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN apk add --no-cache openssl bash && corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml tsconfig.json tsconfig.base.json turbo.json ./
COPY pnpm-lock.yaml* ./
COPY packages ./packages
COPY services/sales-service/package.json ./services/sales-service/package.json
RUN pnpm install --frozen-lockfile --filter @medistock/sales-service...
COPY services/sales-service ./services/sales-service
RUN pnpm --filter @medistock/sales-service^... build
RUN pnpm --filter @medistock/sales-service prisma:generate
RUN pnpm --filter @medistock/sales-service build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3006

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/services/sales-service/package.json ./services/sales-service/package.json
COPY --from=builder --chown=node:node /app/services/sales-service/node_modules ./services/sales-service/node_modules
COPY --from=builder --chown=node:node /app/services/sales-service/dist ./services/sales-service/dist
COPY --from=builder --chown=node:node /app/services/sales-service/generated ./services/sales-service/generated
COPY --from=builder --chown=node:node /app/services/sales-service/prisma ./services/sales-service/prisma

USER node
WORKDIR /app/services/sales-service
EXPOSE 3006
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3   CMD wget -qO- http://127.0.0.1:3006/health || exit 1

CMD ["node", "dist/main.js"]
