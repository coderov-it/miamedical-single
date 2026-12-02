-- Electric mobility categories take a deposit; hand-added like 0006's backfill.
-- The backfill runs only with the column's creation, so a re-run never
-- overwrites what an operator set since.
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'categories' AND column_name = 'requires_deposit') THEN
  ALTER TABLE "categories" ADD COLUMN "requires_deposit" boolean DEFAULT false NOT NULL;
  UPDATE "categories" SET "requires_deposit" = true
  WHERE "code" ILIKE '%scooter%' OR "code" ILIKE '%elettri%';
END IF; END $$;
