ALTER TABLE "public"."standings"
  ADD COLUMN "provider_observed_at" timestamptz,
  ADD COLUMN "provider_updated_at" timestamptz;
