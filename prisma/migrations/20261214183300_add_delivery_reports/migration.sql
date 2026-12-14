ALTER TABLE "Order"
ADD COLUMN "courierReportedAt" TIMESTAMP(3),
ADD COLUMN "disputeWindowEndsAt" TIMESTAMP(3);

CREATE TABLE "DeliveryReport" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "reasonCode" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeliveryReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DeliveryReport_orderId_idx" ON "DeliveryReport"("orderId");
CREATE INDEX "DeliveryReport_courierId_createdAt_idx" ON "DeliveryReport"("courierId", "createdAt");

ALTER TABLE "DeliveryReport"
ADD CONSTRAINT "DeliveryReport_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DeliveryReport"
ADD CONSTRAINT "DeliveryReport_courierId_fkey"
FOREIGN KEY ("courierId") REFERENCES "Courier"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
