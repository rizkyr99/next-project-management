# Deploying to the VPS

Runs Tide on the VPS (the `vps` machine, user `deploy`) with Docker, behind
the Caddy that the Kaya stack already runs there. Neon, Upstash, Resend,
Polar and Sentry stay where they are; only the web server moves.

```
browser ─HTTPS─▶ kaya-caddy-1 ─┬─▶ api:3000       (Kaya, ~/kaya)
                               └─▶ tide-app:3000  (Tide, ~/tide)
```

| Piece | Where |
|---|---|
| `app`: the Next.js standalone server (`Dockerfile`) | `~/tide`, joined to Kaya's `kaya_default` network as `tide-app` |
| `cron`: calls `/api/cron/daily` at 08:00 UTC (`scripts/cron-daily.mjs`) | `~/tide`, replaces Vercel Cron |
| HTTPS | Kaya's Caddy, which imports `~/kaya/sites/*.caddy`; the deploy writes `tide.caddy` there |
| Image | `ghcr.io/<owner>/tide-app`, built by `.github/workflows/deploy-vps.yml` |
| Uploads | the `tide_uploads` volume (unless `BLOB_READ_WRITE_TOKEN` keeps them on Vercel Blob) |

The image is built in GitHub Actions, not on the VPS: a Next.js build needs
1.5–2 GB of memory, which would push the 2 GB server into swap next to Kaya.

The Kaya side (its Caddyfile's `import /etc/caddy/sites/*.caddy` and the
`./sites` mount) lives in the Kaya repo's `deploy/`. Keep it there, or a Kaya
deploy removes it and Tide goes offline.

## One-time setup

1. **DNS.** Point the domain's A record at the VPS (`43.157.225.221`).
2. **Environment on the VPS.** As `deploy`, create `~/tide/.env.production`
   with the production values from `.env.example`, and:
   - `BETTER_AUTH_URL=https://<domain>` (and `NEXT_PUBLIC_APP_URL`, if set).
   - `CRON_SECRET` (required: the `cron` service exits without it).
   - `DATABASE_URL` on the production branch (README, Production line).
   - `chmod 600 ~/tide/.env.production`.
3. **GitHub, in this repo's settings:**
   - Secrets `VPS_HOST`, `VPS_USER` (`deploy`) and `VPS_SSH_KEY`: the same
     deploy key Kaya uses.
   - Optional secret `SENTRY_AUTH_TOKEN`, for source maps.
   - Variables `TIDE_DOMAIN` (the domain, no `https://`),
     `VPS_DEPLOY_ENABLED=true`, and `TIDE_APP_ENV=staging` while on a test
     subdomain (omit it, or `production`, after cutover).
4. **First deploy.** Actions → Deploy (VPS) → Run workflow. It builds, starts
   the app, waits for `/api/health`, then adds the Caddy site; Caddy gets the
   certificate within a minute.
5. **Callbacks.** Add `https://<domain>/api/auth/callback/google` to the Google
   OAuth client; move the Polar webhook to `https://<domain>/api/polar/webhook`;
   point the uptime monitor at `https://<domain>/api/health` (monitoring.md).

The app refuses to start with an incomplete environment (`instrumentation.ts`);
`docker compose -f ~/tide/compose.yaml logs app` names the variable.

## Deploys

For now (staging on a test subdomain), every push to `develop` deploys; the
image build runs `next build`, so a commit that doesn't build never reaches
the server. At production cutover, change the workflow's branch to `main`,
set `TIDE_DOMAIN` to the production domain, remove `TIDE_APP_ENV` (or set
it to `production`) and move the domain's DNS record here.

Run pending migrations first, as before (migrations.md). There's a short gap
while the container restarts.

## Rollback

For a quick rollback, set the previous image on the VPS by hand:

```sh
cd ~/tide
sed -i 's|^TIDE_IMAGE=.*|TIDE_IMAGE=ghcr.io/<owner>/tide-app:<previous sha>|' .env
docker compose up -d --wait
```

## Taking Tide off the shared Caddy

```sh
rm ~/kaya/sites/tide.caddy
docker exec kaya-caddy-1 caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
cd ~/tide && docker compose down
```

## Backups

Uploads live only in the `tide_uploads` volume on this server:

```sh
docker run --rm -v tide_uploads:/u -v "$PWD":/b alpine tar czf /b/tide-uploads.tgz -C /u .
```

The database is backed up by Neon (backups.md).
