# The checks a push to main must pass before it is deployed (infra/scripts/hooks/pre-receive).
# Build context: the files of the pushed commit.
FROM node:24-alpine
RUN apk add --no-cache openssl git && npm install -g pnpm@10.15.0
WORKDIR /repo
# Fetched from the lockfile alone, so packages are not downloaded again until it changes.
COPY pnpm-lock.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile
RUN pnpm run typecheck
RUN pnpm run lint
RUN pnpm run test
