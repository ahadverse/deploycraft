# Build context is the repo root: see infra/docker-compose.yml.
FROM node:24-alpine AS build
RUN npm install -g pnpm@10.15.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json frontend/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
COPY packages/api-client/package.json packages/api-client/
# The root package is included because it holds typescript.
RUN pnpm install --frozen-lockfile --filter deploycraft --filter "frontend..."
COPY tsconfig.base.json ./
COPY packages packages
COPY frontend frontend
# Next.js fixes its rewrites at build time.
ARG API_URL=http://api:4000
ENV API_URL=$API_URL NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter frontend run build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
# If frontend/public is ever added, copy it to ./frontend/public here.
COPY --from=build --chown=node:node /repo/frontend/.next/standalone ./
COPY --from=build --chown=node:node /repo/frontend/.next/static ./frontend/.next/static
USER node
EXPOSE 3000
CMD ["node", "frontend/server.js"]
