-- Backfill from the order history, so "most requested" is truthful on day one
-- rather than ranking every product at zero until the next order lands. One per
-- ORDER, not per unit: a cart holding three of the same product counts once.
-- The backfill runs only with the column's creation; a re-run leaves the live
-- counter alone.
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'order_count') THEN
  ALTER TABLE "products" ADD COLUMN "order_count" integer DEFAULT 0 NOT NULL;
  UPDATE "products" p
  SET "order_count" = agg.orders
  FROM (
    SELECT "product_id", COUNT(DISTINCT "order_id")::int AS orders
    FROM "order_items"
    WHERE "product_id" IS NOT NULL
    GROUP BY "product_id"
  ) agg
  WHERE p."id" = agg."product_id";
END IF; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "products_order_count_idx" ON "products" USING btree ("order_count" desc);
