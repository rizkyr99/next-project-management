# Production image for running Tide on a VPS (see docs/runbooks/vps-deploy.md).
# Vercel doesn't use this file.

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Baked in at build time: the public URL (pre-rendered pages' absolute links
# and the browser bundle), the environment and the Sentry release.
ARG APP_URL
ARG APP_ENV=production
ARG GIT_COMMIT_SHA=
RUN test -n "$APP_URL" || (echo "Build arg APP_URL is required, e.g. https://app.example.com" && exit 1)
ENV NEXT_PUBLIC_APP_URL=$APP_URL \
    NEXT_PUBLIC_APP_ENV=$APP_ENV \
    SENTRY_RELEASE=$GIT_COMMIT_SHA \
    NEXT_TELEMETRY_DISABLED=1
# Real secrets aren't needed to build, only values modules read when they
# load (as in CI's build job); nothing connects to them. They stay in this
# stage. The server checks the real ones when it starts (instrumentation.ts).
# An optional Sentry token uploads source maps:
#   docker build --secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN ...
RUN --mount=type=secret,id=sentry_auth_token \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)" \
    DATABASE_URL=postgres://build:build@localhost:5432/build \
    BETTER_AUTH_SECRET=build-only-placeholder-0123456789abcdef0123456789 \
    BETTER_AUTH_URL=$APP_URL \
    RESEND_API_KEY=re_build_placeholder \
    STRIPE_SECRET_KEY=sk_test_build_placeholder \
    npm run build

FROM node:24-bookworm-slim AS run
WORKDIR /app
ARG GIT_COMMIT_SHA=
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    GIT_COMMIT_SHA=$GIT_COMMIT_SHA
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node scripts/cron-daily.mjs ./scripts/cron-daily.mjs
# Uploads (lib/storage.ts local mode) live here; compose.yaml mounts a volume.
RUN mkdir -p .data/uploads && chown -R node:node .data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
