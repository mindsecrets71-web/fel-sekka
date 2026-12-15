ALTER TABLE "Merchant"
ADD COLUMN "pickupLatitude" DOUBLE PRECISION,
ADD COLUMN "pickupLongitude" DOUBLE PRECISION;

UPDATE "Merchant"
SET
  "pickupLatitude" = "latitude"::DOUBLE PRECISION,
  "pickupLongitude" = "longitude"::DOUBLE PRECISION
WHERE "latitude" IS NOT NULL AND "longitude" IS NOT NULL;
