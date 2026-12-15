ALTER TABLE "Order"
ADD COLUMN "pickupLatitude" DOUBLE PRECISION,
ADD COLUMN "pickupLongitude" DOUBLE PRECISION;

UPDATE "Order"
SET
    "pickupLatitude" = "pickupLat"::DOUBLE PRECISION,
    "pickupLongitude" = "pickupLng"::DOUBLE PRECISION
WHERE "pickupLat" IS NOT NULL OR "pickupLng" IS NOT NULL;
