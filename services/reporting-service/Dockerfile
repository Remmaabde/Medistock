# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN apk add --no-cache openssl bash && corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml tsconfig.json tsconfig.base.json turbo.json ./
COPY pnpm-lock.yaml* ./
COPY packages ./packages
COPY services/reporting-service/package.json ./services/reporting-service/package.json
RUN pnpm install --frozen-lockfile --filter @medistock/reporting-service...
COPY services/reporting-service ./services/reporting-service
RUN pnpm --filter @medistock/reporting-service^... build
RUN pnpm --filter @medistock/reporting-service prisma:generate
RUN pnpm --filter @medistock/reporting-service build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3008

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/services/reporting-service/package.json ./services/reporting-service/package.json
COPY --from=builder --chown=node:node /app/services/reporting-service/node_modules ./services/reporting-service/node_modules
COPY --from=builder --chown=node:node /app/services/reporting-service/dist ./services/reporting-service/dist
COPY --from=builder --chown=node:node /app/services/reporting-service/generated ./services/reporting-service/generated
COPY --from=builder --chown=node:node /app/services/reporting-service/prisma ./services/reporting-service/prisma

USER node
WORKDIR /app/services/reporting-service
EXPOSE 3008
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3   CMD wget -qO- http://127.0.0.1:3008/health || exit 1

CMD ["node", "dist/main.js"]
