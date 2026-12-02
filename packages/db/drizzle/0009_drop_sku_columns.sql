DROP INDEX IF EXISTS "products_sku_key";--> statement-breakpoint
ALTER TABLE "product_addons" DROP COLUMN IF EXISTS "sku";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN IF EXISTS "sku";--> statement-breakpoint
ALTER TABLE "order_items" DROP COLUMN IF EXISTS "sku";