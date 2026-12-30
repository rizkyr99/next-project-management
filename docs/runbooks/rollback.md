# Runbook: rolling back a deploy

Production runs on the VPS and deploys from `main` ([vps-deploy.md](vps-deploy.md)). Rolling back starts an earlier image that is already built, so it takes about a minute.

## Roll back

1. Find the last good commit: GitHub → Actions → **Deploy (VPS)**, branch `main`. Copy its full SHA.
2. On the VPS, as `deploy`:

   ```sh
   cd ~/tide
   sed -i 's|^TIDE_IMAGE=.*|TIDE_IMAGE=ghcr.io/<owner>/tide-app:<previous sha>|' .env
   docker compose up -d --wait
   ```

3. Confirm the domain serves it: `GET /api/health` shows its commit.

The next push to `main` deploys that commit, so don't merge anything there until the fix is ready.

## Then fix forward

Revert or fix on a branch → PR to `develop` → release PR to `main`, as usual. Don't force-push `main`.

## Schema changes need care

A rollback doesn't undo migrations. Old code usually works with a newer schema if migrations only **add** things (new tables, nullable columns). If the bad release dropped or renamed a column the old code uses, rolling back breaks too: restore the data/schema first ([backups.md](backups.md)), or fix forward. Keep migrations additive, and remove old columns in a later release.

## Environment variable changes

The app reads `~/tide/.env.production` when its container starts. After a change, or to undo one, edit the file and recreate the containers:

```sh
cd ~/tide && docker compose up -d --wait --force-recreate
```

`NEXT_PUBLIC_*` values are built into the image, so those need a new deploy (Actions → Deploy (VPS) → Run workflow).
