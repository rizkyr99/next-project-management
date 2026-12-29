ALTER TABLE "project" ADD COLUMN "key" varchar(10);--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "next_task_number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "number" integer;--> statement-breakpoint
WITH words AS (
  SELECT
    p.id,
    p.workspace_id,
    p.created_at,
    regexp_split_to_array(
      trim(
        regexp_replace(
          regexp_replace(
            regexp_replace(p.name, '([a-z0-9])([A-Z])', '\1 \2', 'g'),
            '([A-Z]+)([A-Z][a-z])', '\1 \2', 'g'
          ),
          '[^A-Za-z0-9]+', ' ', 'g'
        )
      ),
      '\s+'
    ) AS parts
  FROM "project" p
),
raw_keys AS (
  SELECT
    id,
    workspace_id,
    created_at,
    CASE
      WHEN array_length(parts, 1) IS NULL OR parts[1] = '' THEN 'PRJ'
      WHEN array_length(parts, 1) = 1 THEN
        CASE
          WHEN length(upper(parts[1])) < 2 THEN upper(parts[1]) || 'P'
          ELSE left(upper(parts[1]), 3)
        END
      ELSE
        left(
          upper(
            coalesce(left(parts[1], 1), '') ||
            coalesce(left(parts[2], 1), '') ||
            coalesce(left(parts[3], 1), '') ||
            coalesce(left(parts[4], 1), '')
          ),
          4
        )
    END AS base_key
  FROM words
),
sanitized AS (
  SELECT
    id,
    workspace_id,
    created_at,
    CASE
      WHEN base_key ~ '^[A-Z][A-Z0-9]+$' THEN base_key
      ELSE 'PRJ'
    END AS clean_key
  FROM raw_keys
),
deduped AS (
  SELECT
    id,
    CASE
      WHEN row_number() OVER (PARTITION BY workspace_id, clean_key ORDER BY created_at, id) = 1 THEN clean_key
      ELSE left(clean_key, 4) || row_number() OVER (PARTITION BY workspace_id, clean_key ORDER BY created_at, id)::text
    END AS final_key
  FROM sanitized
)
UPDATE "project" p
SET "key" = d.final_key
FROM deduped d
WHERE p.id = d.id AND p."key" IS NULL;--> statement-breakpoint
WITH numbered AS (
  SELECT
    t.id,
    row_number() OVER (PARTITION BY t.project_id ORDER BY t.created_at, t."order", t.id)::integer AS seq
  FROM "task" t
)
UPDATE "task" t
SET "number" = n.seq
FROM numbered n
WHERE t.id = n.id AND t."number" IS NULL;--> statement-breakpoint
UPDATE "project" p
SET "next_task_number" = COALESCE((SELECT MAX(t."number") FROM "task" t WHERE t.project_id = p.id), 0) + 1;--> statement-breakpoint
ALTER TABLE "project" ALTER COLUMN "key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "task" ALTER COLUMN "number" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "project_workspace_key_unique" ON "project" USING btree ("workspace_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "task_project_number_unique" ON "task" USING btree ("project_id","number");
