DO $$ BEGIN IF to_regtype('public.order_source') IS NULL THEN
  CREATE TYPE "public"."order_source" AS ENUM('online', 'manual');
END IF; END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "order_link_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"steps" text NOT NULL,
	"include_details" boolean NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_by_admin_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_fiscal_check";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "source" "order_source" DEFAULT 'online' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "created_by_admin_user_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "discount_reason" text;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_link_tokens_order_fk' AND conrelid = 'public.order_link_tokens'::regclass) THEN
  ALTER TABLE "order_link_tokens" ADD CONSTRAINT "order_link_tokens_order_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_link_tokens_admin_fk' AND conrelid = 'public.order_link_tokens'::regclass) THEN
  ALTER TABLE "order_link_tokens" ADD CONSTRAINT "order_link_tokens_admin_fk" FOREIGN KEY ("created_by_admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;
END IF; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_link_tokens_order_idx" ON "order_link_tokens" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_link_tokens_expires_idx" ON "order_link_tokens" USING btree ("expires_at");--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_created_by_admin_fk' AND conrelid = 'public.orders'::regclass) THEN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_created_by_admin_fk" FOREIGN KEY ("created_by_admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;
END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_discount_check' AND conrelid = 'public.orders'::regclass) THEN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_check" CHECK ("orders"."discount_total" >= 0 AND "orders"."discount_total" <= "orders"."subtotal" + "orders"."shipping_total");
END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_manual_actor_check' AND conrelid = 'public.orders'::regclass) THEN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_manual_actor_check" CHECK ("orders"."source" <> 'manual' OR "orders"."created_by_admin_user_id" IS NOT NULL);
END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_fiscal_check' AND conrelid = 'public.orders'::regclass) THEN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_fiscal_check" CHECK ("orders"."source" = 'manual' OR (
        ("orders"."customer_type" <> 'private' OR "orders"."codice_fiscale" IS NOT NULL)
        AND ("orders"."customer_type" <> 'company' OR ("orders"."partita_iva" IS NOT NULL AND "orders"."codice_fiscale" IS NOT NULL))));
END IF; END $$;