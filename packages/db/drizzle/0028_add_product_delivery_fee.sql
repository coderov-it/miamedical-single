ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "delivery_fee" numeric(12, 2);--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_delivery_fee_check' AND conrelid = 'public.products'::regclass) THEN
  ALTER TABLE "products" ADD CONSTRAINT "products_delivery_fee_check" CHECK ("products"."delivery_fee" IS NULL OR "products"."delivery_fee" >= 0);
END IF; END $$;