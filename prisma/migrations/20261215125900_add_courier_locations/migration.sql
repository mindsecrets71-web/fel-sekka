CREATE TABLE "CourierLocation" (
    "id" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "orderId" TEXT NOT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourierLocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CourierLocation_orderId_key"
ON "CourierLocation"("orderId");

CREATE INDEX "CourierLocation_courierId_updatedAt_idx"
ON "CourierLocation"("courierId", "updatedAt");

ALTER TABLE "CourierLocation"
ADD CONSTRAINT "CourierLocation_courierId_fkey"
FOREIGN KEY ("courierId") REFERENCES "Courier"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CourierLocation"
ADD CONSTRAINT "CourierLocation_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
