# Deploying to the VPS

Runs Tide on the VPS (the `vps` machine, user `deploy`) with Docker, behind
the Caddy that the Kaya stack already runs there. Neon, Upstash, Resend,
billing and Sentry stay where they are; only the web server moves.

Two instances, picked by the branch that was pushed:

| Branch | Instance | Folder | Domain variable | `APP_ENV` |
|---|---|---|---|---|
| `main` | production | `~/tide` | `TIDE_DOMAIN` | `production` |
| `develop` | staging | `~/tide-staging` | `TIDE_STAGING_DOMAIN` | `staging` |

```
browser ─HTTPS─▶ kaya-caddy-1 ─┬─▶ api:3000               (Kaya, ~/kaya)
                               ├─▶ tide-app:3000          (production, ~/tide)
                               └─▶ tide-staging-app:3000  (staging, ~/tide-staging)
```

| Piece | Where |
|---|---|
| `app`: the Next.js standalone server (`Dockerfile`) | the instance's folder, joined to Kaya's `kaya_default` network as `<folder>-app` |
| `cron`: calls `/api/cron/daily` at 08:00 UTC (`scripts/cron-daily.mjs`) | the instance's folder |
| HTTPS | Kaya's Caddy, which imports `~/kaya/sites/*.caddy`; each deploy writes `<folder>.caddy` there |
| Image | `ghcr.io/<owner>/tide-app:<sha>`, built by `.github/workflows/deploy-vps.yml` |
| Uploads | Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, else the `<folder>_uploads` volume |

The folder name is the Compose project name, so the two instances' containers
and volumes don't collide. Each folder has its own `.env.production` (the
app's settings) and `.env` (Compose's: `STACK`, `TIDE_IMAGE`, `DOMAIN`,
`APP_ENV`, written by the deploy).

The image is built in GitHub Actions, not on the VPS: a Next.js build needs
1.5–2 GB of memory, which would push the 2 GB server into swap next to Kaya.
Each running instance uses about 400 MB.

The Kaya side (its Caddyfile's `import /etc/caddy/sites/*.caddy` and the
`./sites` mount) lives in the Kaya repo's `deploy/`. Keep it there, or a Kaya
deploy removes it and Tide goes offline.

## One-time setup (per instance)

1. **DNS.** An A record for the domain pointing at the VPS (`43.157.225.221`),
   **DNS only** in Cloudflare: Caddy needs to answer the certificate
   challenge itself, and the proxy would hide visitors' IPs from the rate
   limits.
2. **Environment on the VPS.** As `deploy`, create
   `~/<folder>/.env.production` with the instance's values from
   `.env.example`, and:
   - `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL`: `https://<domain>`.
   - `CRON_SECRET` (required: the `cron` service exits without it).
   - `DATABASE_URL`: the production branch for production, the dev branch for
     staging (README, Production line).
   - `chmod 600` the file.
3. **GitHub, in this repo's settings:**
   - Secrets `VPS_HOST`, `VPS_USER` (`deploy`) and `VPS_SSH_KEY`: the same
     deploy key Kaya uses.
   - Optional secret `SENTRY_AUTH_TOKEN`, for source maps.
   - Variables `TIDE_DOMAIN`, `TIDE_STAGING_DOMAIN` (no `https://`) and
     `VPS_DEPLOY_ENABLED=true`.
4. **First deploy.** Push the branch, or Actions → Deploy (VPS) → Run
   workflow on it. It builds, starts the app, waits for `/api/health`, then
   adds the Caddy site; Caddy gets the certificate within a minute of DNS
   pointing here.
5. **Callbacks** for a new domain: the Google OAuth origin and
   `https://<domain>/api/auth/callback/google`, the billing webhook URL, and
   the uptime monitor on `https://<domain>/api/health` (monitoring.md).

The app refuses to start with an incomplete environment (`instrumentation.ts`);
`docker compose -f ~/<folder>/compose.yaml logs app` names the variable.

## Deploys

Every push to `main` deploys production and every push to `develop` deploys
staging. The image build runs `next build`, so a commit that doesn't build
never reaches the server.

Run pending migrations first, as before (migrations.md). There's a short gap
while the container restarts.

## Rollback

Set the previous image on the VPS by hand (the SHAs are the Deploy (VPS)
runs' commits):

```sh
cd ~/tide
sed -i 's|^TIDE_IMAGE=.*|TIDE_IMAGE=ghcr.io/<owner>/tide-app:<previous sha>|' .env
docker compose up -d --wait
```

The next push to `main` deploys that commit again, so merge the fix first.

There is no standby host: the Vercel project was deleted on 2026-12-30. If the
VPS itself is lost, set up a new server with the Kaya stack, follow the
one-time setup above there, and point the DNS record at it. The daily job
comes with it, because `cron` is part of the same `compose.yaml`. The database
(Neon) and uploads (Vercel Blob) don't live on the VPS.

## Taking an instance off the shared Caddy

```sh
rm ~/kaya/sites/<folder>.caddy
docker exec kaya-caddy-1 caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
cd ~/<folder> && docker compose down
```

## Backups

Local uploads (only without `BLOB_READ_WRITE_TOKEN`) live only in the
instance's volume on this server:

```sh
docker run --rm -v tide_uploads:/u -v "$PWD":/b alpine tar czf /b/tide-uploads.tgz -C /u .
```

The database is backed up by Neon (backups.md).
