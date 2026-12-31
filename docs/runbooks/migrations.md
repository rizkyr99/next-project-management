# Runbook: database migrations

Migrations in `db/migrations/` are the **source of truth** for the database schema. `db/schema.ts` describes the schema in TypeScript, and every change to it must ship with a generated migration.

## Day-to-day workflow

```bash
# 1. Edit db/schema.ts
# 2. Generate a migration and review the SQL it writes
npm run db:generate -- --name short_description
# 3. Commit schema.ts + the new files in db/migrations/ together
# 4. Apply to your database
npm run db:migrate
```

- **Never run `drizzle-kit push` against a shared or production database.** It changes the schema without recording a migration, which is how the history drifted before (see "Baseline: 0002" below).
- `npm run db:check` checks that the migration history is internally consistent.
- CI (`Migrations` job) builds a fresh Postgres from migrations alone, then runs `db:generate` and fails if it produces anything. That catches a `schema.ts` change that was committed without its migration.

## How drizzle decides what to apply

`drizzle-kit migrate` keeps a ledger in `drizzle.__drizzle_migrations` (`id`, `hash`, `created_at`). It reads the **latest `created_at`** in that table and applies every local migration whose journal `when` (in `db/migrations/meta/_journal.json`) is newer. It doesn't compare hashes. Each migration runs in a transaction, so a failing migration rolls back cleanly.

So "baselining" a database whose tables already exist means inserting a ledger row for that migration with `created_at` equal to its journal `when`.

## Baseline: 0002_sync_missing_tables (one-time)

**Background.** The `comment`, `activity_log`, `call_participant` and `webrtc_signal` tables and the `signal_type` enum were created with `drizzle-kit push`, so the history only covered 13 of 17 tables. `0002_sync_missing_tables` adds them, which lets a fresh database be rebuilt from history. Databases that already have these tables must be **baselined** (marked as applied) rather than migrated. Otherwise `migrate` fails on `CREATE TYPE "signal_type"` (it already exists) and the deploy breaks.

**State found on 2026-11-16** (Neon DB in local `.env`):

| id | hash | created_at | file |
|---|---|---|---|
| 1 | `a48817d9…3cba8` | 1776218174343 | `0000_open_stone_men` |
| 2 | `f4fb30b4…2c823` | 1776331283379 | `0001_watery_wendell_vaughn` |
| 3 | `e64d999c…00723` | 1776400000000 | *no matching file.* Likely a hand-inserted baseline from April. Leave it alone; it's harmless. |

**Verified locally before touching Neon:** Neon's schema was restored into Postgres 17 together with the ledger above. `migrate` without the baseline row exited 1 and changed nothing. With the row, it reported success and made no changes. A database built from zero via migrations matches Neon's schema, except for six primary-key constraint names: Neon has `users_pkey`, `projects_pkey`, `sessions_pkey`, `accounts_pkey`, `verifications_pkey` and `workspaces_pkey`, where a fresh DB has the singular forms. These are left over from old table renames. Drizzle doesn't track PK names, so this is cosmetic and intentionally left as is.

### Steps (run once per existing environment: production, plus any long-lived preview/dev DB)

1. **Snapshot.** In the Neon console, create a branch of the database named `pre-migration-baseline`. It's free and gives you an instant rollback.
2. **Check the ledger** (in the Neon SQL editor or `psql`):
   ```sql
   SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY id;
   SELECT to_regtype('public.signal_type'), to_regclass('public.comment');  -- both non-null = tables exist
   ```
   Continue only if the latest `created_at` is **below** `1794837097833` and the four tables exist.
3. **Insert the baseline row:**
   ```sql
   INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
   VALUES ('3d3363a08cc4dd2d2eace08b58c66a0ae516e1e16daa78f89b0eb9133779aa31', 1794837097833);
   ```
   The hash is `sha256` of `db/migrations/0002_sync_missing_tables.sql` (`shasum -a 256 <file>`), and `created_at` is its journal `when`.
4. **Verify:** `DATABASE_URL=<that db> npm run db:migrate` reports success. It makes no changes *for 0002*, but it **applies any newer migration**, such as `0003_token_invites` (which expires legacy pending invites and adds three unique indexes). Review newer migrations before running this, and take the snapshot first.

**Production history:** baselined `0002` on 2026-11-16, then applied `0003` the same day after the Neon snapshot `pre-migration-0003`. `0008_attachments` (additive) applied on 2026-11-18 after the snapshot `pre-migration-0008`, with a guarded script (stops unless production is exactly at `0007`) run in the Neon SQL Editor; verified: table present, ledger at `0008`. `0009_priorities_reactions_favorites` (additive) applied the same day after the snapshot `pre-migration-0009`, same guarded procedure; verified: both new tables and `task.due_has_time` present, ledger at `0009`. `0010_labels` (additive) applied before the labels release (#88), after the snapshot `pre-migration-0010`, same guarded procedure; verified: both new tables present, ledger at `0010`. `0011_checklists` (additive) applied before the checklists release (#92), after the snapshot `pre-migration-0011`, same guarded procedure; verified: `checklist_item` present, ledger at `0011`. `0012_project_details_archive` (additive: the `project_status` enum and four nullable `project` columns) applied before the B6/B7 release (#95), after the snapshot `pre-migration-0012`, same guarded procedure; verified: 4 new columns, ledger at `0012`. `0013_client_guests` (additive: the `guest` value on `role`, the `project_guest` table and `workspace_invite.project_ids`) applied before the C1 release (#97), after the snapshot `pre-migration-0013`, same guarded procedure; verified: guest role, new table and invite column present, ledger at `0013`. `0014_internal_comments` (additive: `comment.client_visible`, default false, with guest-authored comments set visible) applied before the C2 release (#100), after the snapshot `pre-migration-0014`, same guarded procedure; verified: column present, no hidden guest comments, ledger at `0014`. `0015_approvals` (additive: the `approval_status` enum, three `notification_type` values and the `task_approval` table) applied before the C3 release (#103), after the snapshot `pre-migration-0015`, same guarded procedure; verified: 4 statuses, 3 notification types, table present, ledger at `0015`. `0016_share_link` (additive: nullable `project.share_token` and its unique index) applied before the C4 release (#106), after the snapshot `pre-migration-0016`, same guarded procedure; verified: column and index present, ledger at `0016`. `0017_templates` (additive: the `project_template` table) applied before the B5 release (#112), after a snapshot, same guarded procedure; verified: table and 2 foreign keys present, ledger at `0017`. `0018_task_files` (additive: `attachment.listed` and `attachment.client_visible`, both default false) applied before the B3 release (#115), after a snapshot, same guarded procedure; verified: 2 new columns, no listed files, ledger at `0018`. `0019_workspace_billing` (`subscription.workspace_id`, unique and cascading; `user_id` made nullable with set null) applied before the E1 release (#120), after a snapshot, same guarded procedure; verified: column present, `user_id` nullable, no live subscriptions, ledger at `0019`. `0020_trials` (additive: `workspace.trial_ends_at`, `trial_reminder_sent_at`, `trial_ended_sent_at`, all nullable) applied before the E2/E3 release (#124), after a snapshot, same guarded procedure; verified: 3 new columns, no workspace on a trial, ledger at `0020`. `0021_feedback` (additive: the `feedback` table) applied before the E5 release (#131), after a snapshot, same guarded procedure; verified: table and 2 foreign keys present, ledger at `0021`. `0022_start_dates` (additive: nullable `task.start_date`) applied before the B4 release (#135), after a snapshot, same guarded procedure; verified: column present, no task with a start date, ledger at `0022`. Pre-checks: no duplicate memberships or invite tokens, and 2 legacy pending invites, which were expired. `0026_mcp_oauth`, `0027_task_identifiers` and `0028_polar_billing` applied on 2026-12-29 with the Polar release (#172), after the snapshot `pre-migration-0026`. They aren't additive (0027 makes `task.number` required, 0028 renames the Stripe billing columns), so they were dry-run on production in a rolled-back transaction first, then applied with `drizzle-kit migrate` as the new image finished building. The 4 Stripe test-mode subscription rows were deleted beforehand (no real subscribers). Verified: 17 projects keyed, no task without a number, `subscription.polar_customer_id` and the 3 `oauth_*` tables present, ledger at `0028`. `0029_admin_dashboard` (additive: `admin_audit_log` and three nullable `workspace.plan_override*` columns) is in production too; its date and checks weren't recorded. `0030_milestones` (additive: the `milestone` table and nullable `task.milestone_id`) applied on 2026-12-30 with the milestones release (#193), guarded by production's branch ID and the ledger being at `0029`. `0031_prepaid_plans` (additive: the `prepaid_payment_status` enum, the `prepaid_payment` table and two nullable `workspace` columns) applied on 2026-12-31 with #212, after the snapshot `pre-migration-0031`, with the same guards; verified: table and both columns present, ledger at `0031`. `0032_workspace_image` (additive: nullable `workspace.image`) applied the same day with #215, after the snapshot `pre-migration-0032`, with the same guards; verified: column present, ledger at `0032`.

If a database has **no** `drizzle` schema at all, it was built only with `push`. Restore a copy of it locally (`pg_dump --schema-only`), then work out which rows to insert using the same method before you touch it.
