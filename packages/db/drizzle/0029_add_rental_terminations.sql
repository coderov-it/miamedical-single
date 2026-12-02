CREATE TABLE IF NOT EXISTS "rental_terminations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text NOT NULL,
	"order_id" uuid NOT NULL,
	"language" text NOT NULL,
	"document_data" jsonb NOT NULL,
	"signing_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sent_at" timestamp with time zone,
	"viewed_at" timestamp with time zone,
	"signed_at" timestamp with time zone,
	"signature_data" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rental_terminations_signed_check" CHECK (("rental_terminations"."signed_at" IS NULL) = ("rental_terminations"."signature_data" IS NULL))
);
--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rental_terminations_order_id_orders_id_fk' AND conrelid = 'public.rental_terminations'::regclass) THEN
  ALTER TABLE "rental_terminations" ADD CONSTRAINT "rental_terminations_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;
END IF; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "rental_terminations_number_key" ON "rental_terminations" USING btree ("number");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "rental_terminations_order_key" ON "rental_terminations" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rental_terminations_links_idx" ON "rental_terminations" USING gin ("signing_links");