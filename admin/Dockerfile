# Build context is the repo root: see infra/docker-compose.yml.
FROM node:24-alpine AS build
RUN npm install -g pnpm@10.15.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY admin/package.json admin/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
COPY packages/api-client/package.json packages/api-client/
# The root package is included because it holds typescript.
RUN pnpm install --frozen-lockfile --filter deploycraft --filter "admin..."
COPY tsconfig.base.json ./
COPY packages packages
COPY admin admin
RUN pnpm --filter admin run build

FROM caddy:2.11-alpine AS runtime
COPY admin/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/admin/dist /srv/admin
EXPOSE 80
