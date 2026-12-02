-- Backfill with the exact expression the price sort computed per row until now,
-- so the first sort that reads the column orders the catalogue as the last one
-- that did not. From here on the application writes it on every save — see
-- `startingPrice()` in @mia/pricing. The backfill runs only with the column's
-- creation.
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'starting_price') THEN
  ALTER TABLE "products" ADD COLUMN "starting_price" numeric(12, 2);
  UPDATE "products"
  SET "starting_price" = COALESCE(
    "base_price",
    (SELECT MIN((entry->>'price')::numeric)
       FROM jsonb_array_elements("rental_packages") AS entry)
  );
END IF; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "products_status_mode_starting_price_idx" ON "products" USING btree ("status","pricing_mode","starting_price");
