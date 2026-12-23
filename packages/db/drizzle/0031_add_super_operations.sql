CREATE TABLE IF NOT EXISTS "super_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operation" text NOT NULL,
	"target_label" text NOT NULL,
	"customer_account_id" uuid,
	"order_id" uuid,
	"reason" text NOT NULL,
	"before" jsonb NOT NULL,
	"after" jsonb NOT NULL,
	"actor_admin_user_id" uuid,
	"actor_email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'super_operations_order_id_orders_id_fk' AND conrelid = 'public.super_operations'::regclass) THEN
  ALTER TABLE "super_operations" ADD CONSTRAINT "super_operations_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'super_operations_customer_fk' AND conrelid = 'public.super_operations'::regclass) THEN
  ALTER TABLE "super_operations" ADD CONSTRAINT "super_operations_customer_fk" FOREIGN KEY ("customer_account_id") REFERENCES "public"."customer_accounts"("id") ON DELETE set null ON UPDATE no action;
END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'super_operations_actor_fk' AND conrelid = 'public.super_operations'::regclass) THEN
  ALTER TABLE "super_operations" ADD CONSTRAINT "super_operations_actor_fk" FOREIGN KEY ("actor_admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;
END IF; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "super_operations_created_idx" ON "super_operations" USING btree ("created_at" desc);