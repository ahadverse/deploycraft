# Build context is the repo root: see infra/docker-compose.yml.
FROM node:24-alpine AS base
# Prisma's migration engine needs the openssl package on Alpine.
RUN apk add --no-cache openssl && npm install -g pnpm@10.15.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/
COPY packages/shared/package.json packages/shared/

FROM base AS build
# The install runs `prisma generate`, which needs these files.
COPY backend/prisma backend/prisma
COPY backend/prisma.config.ts backend/
COPY backend/src/core/load-env.ts backend/src/core/
RUN pnpm install --frozen-lockfile --filter deploycraft --filter "backend..."
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY backend backend
RUN pnpm --filter backend run build

# One-off job: apply database migrations, create any missing plans, then exit.
FROM build AS migrate
WORKDIR /repo/backend
USER node
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && node_modules/.bin/tsx prisma/seed.ts"]

FROM base AS prod-deps
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter "backend..."

FROM docker:29-cli AS docker-cli

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /repo
RUN apk add --no-cache ca-certificates curl git tar
COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker
ARG NIXPACKS_VERSION=1.41.0
RUN set -eux; \
  case "$(uname -m)" in \
    x86_64) \
      curl -fsSL "https://github.com/railwayapp/nixpacks/releases/download/v${NIXPACKS_VERSION}/nixpacks-v${NIXPACKS_VERSION}-x86_64-unknown-linux-musl.tar.gz" -o /tmp/nixpacks.tar.gz; \
      tar -xzf /tmp/nixpacks.tar.gz -C /usr/local/bin nixpacks; \
      rm -f /tmp/nixpacks.tar.gz ;; \
    aarch64) \
      curl -fsSL "https://github.com/railwayapp/nixpacks/releases/download/v${NIXPACKS_VERSION}/nixpacks-v${NIXPACKS_VERSION}-aarch64-unknown-linux-musl.tar.gz" -o /tmp/nixpacks.tar.gz; \
      tar -xzf /tmp/nixpacks.tar.gz -C /usr/local/bin nixpacks; \
      rm -f /tmp/nixpacks.tar.gz ;; \
    *) echo "Unsupported Nixpacks architecture: $(uname -m)" >&2; exit 1 ;; \
  esac
COPY --from=prod-deps /repo ./
COPY --from=build /repo/backend/dist backend/dist
WORKDIR /repo/backend
USER node
EXPOSE 4000
CMD ["node", "--enable-source-maps", "dist/server.js"]
