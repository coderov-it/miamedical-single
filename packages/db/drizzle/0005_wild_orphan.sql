ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_rental_packages_check";--> statement-breakpoint
ALTER TABLE "products" ALTER COLUMN "base_price" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "marketing_rate" numeric(12, 2);--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_base_price_check' AND conrelid = 'public.products'::regclass) THEN
  ALTER TABLE "products" ADD CONSTRAINT "products_base_price_check" CHECK (("products"."pricing_mode" = 'fixed') = ("products"."base_price" IS NOT NULL));
END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_marketing_rate_check' AND conrelid = 'public.products'::regclass) THEN
  ALTER TABLE "products" ADD CONSTRAINT "products_marketing_rate_check" CHECK ("products"."marketing_rate" IS NULL OR "products"."pricing_mode" = 'rental');
END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_rental_packages_check' AND conrelid = 'public.products'::regclass) THEN
  ALTER TABLE "products" ADD CONSTRAINT "products_rental_packages_check" CHECK (CASE WHEN "products"."pricing_mode" = 'rental'
                 THEN jsonb_array_length("products"."rental_packages") >= 1
                 ELSE "products"."rental_packages" = '[]'::jsonb END);
END IF; END $$;