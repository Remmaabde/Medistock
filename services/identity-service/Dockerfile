# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN apk add --no-cache openssl bash && corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml tsconfig.json tsconfig.base.json turbo.json ./
COPY pnpm-lock.yaml* ./
COPY packages ./packages
COPY services/identity-service/package.json ./services/identity-service/package.json
RUN pnpm install --frozen-lockfile --filter @medistock/identity-service...
COPY services/identity-service ./services/identity-service
RUN pnpm --filter @medistock/identity-service^... build
RUN pnpm --filter @medistock/identity-service prisma:generate
RUN pnpm --filter @medistock/identity-service build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/services/identity-service/package.json ./services/identity-service/package.json
COPY --from=builder --chown=node:node /app/services/identity-service/node_modules ./services/identity-service/node_modules
COPY --from=builder --chown=node:node /app/services/identity-service/dist ./services/identity-service/dist
COPY --from=builder --chown=node:node /app/services/identity-service/generated ./services/identity-service/generated
COPY --from=builder --chown=node:node /app/services/identity-service/prisma ./services/identity-service/prisma

USER node
WORKDIR /app/services/identity-service
EXPOSE 3001
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3   CMD wget -qO- http://127.0.0.1:3001/health || exit 1

CMD ["node", "dist/main.js"]
