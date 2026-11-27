# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN apk add --no-cache openssl bash && corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml tsconfig.json tsconfig.base.json turbo.json ./
COPY pnpm-lock.yaml* ./
COPY packages ./packages
COPY services/procurement-service/package.json ./services/procurement-service/package.json
RUN pnpm install --frozen-lockfile --filter @medistock/procurement-service...
COPY services/procurement-service ./services/procurement-service
RUN pnpm --filter @medistock/procurement-service^... build
RUN pnpm --filter @medistock/procurement-service prisma:generate
RUN pnpm --filter @medistock/procurement-service build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3005

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/services/procurement-service/package.json ./services/procurement-service/package.json
COPY --from=builder --chown=node:node /app/services/procurement-service/node_modules ./services/procurement-service/node_modules
COPY --from=builder --chown=node:node /app/services/procurement-service/dist ./services/procurement-service/dist
COPY --from=builder --chown=node:node /app/services/procurement-service/generated ./services/procurement-service/generated
COPY --from=builder --chown=node:node /app/services/procurement-service/prisma ./services/procurement-service/prisma

USER node
WORKDIR /app/services/procurement-service
EXPOSE 3005
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3   CMD wget -qO- http://127.0.0.1:3005/health || exit 1

CMD ["node", "dist/main.js"]
