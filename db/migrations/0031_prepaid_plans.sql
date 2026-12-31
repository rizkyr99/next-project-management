CREATE TYPE "public"."prepaid_payment_status" AS ENUM('pending', 'paid', 'expired', 'failed', 'refunded');--> statement-breakpoint
CREATE TABLE "prepaid_payment" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text,
	"user_id" text,
	"provider" text NOT NULL,
	"plan" text NOT NULL,
	"months" integer NOT NULL,
	"amount_idr" integer NOT NULL,
	"status" "prepaid_payment_status" DEFAULT 'pending' NOT NULL,
	"transaction_id" text,
	"method" text,
	"paid_at" timestamp with time zone,
	"plan_ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspace" ADD COLUMN "prepaid_plan" text;--> statement-breakpoint
ALTER TABLE "workspace" ADD COLUMN "prepaid_ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "prepaid_payment" ADD CONSTRAINT "prepaid_payment_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prepaid_payment" ADD CONSTRAINT "prepaid_payment_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prepaid_payment_workspaceId_idx" ON "prepaid_payment" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "prepaid_payment_transaction_idx" ON "prepaid_payment" USING btree ("provider","transaction_id");