ALTER TABLE "subscription" RENAME COLUMN "stripe_customer_id" TO "polar_customer_id";--> statement-breakpoint
ALTER TABLE "subscription" RENAME COLUMN "stripe_subscription_id" TO "polar_subscription_id";--> statement-breakpoint
ALTER TABLE "subscription" RENAME COLUMN "stripe_price_id" TO "polar_product_id";--> statement-breakpoint
ALTER TABLE "subscription" RENAME COLUMN "stripe_current_period_end" TO "polar_current_period_end";--> statement-breakpoint
ALTER TABLE "subscription" DROP CONSTRAINT "subscription_stripe_customer_id_unique";--> statement-breakpoint
ALTER TABLE "subscription" DROP CONSTRAINT "subscription_stripe_subscription_id_unique";--> statement-breakpoint
ALTER TABLE "subscription" ADD CONSTRAINT "subscription_polar_customer_id_unique" UNIQUE("polar_customer_id");--> statement-breakpoint
ALTER TABLE "subscription" ADD CONSTRAINT "subscription_polar_subscription_id_unique" UNIQUE("polar_subscription_id");