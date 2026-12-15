ALTER TABLE "PushSubscription"
ALTER COLUMN "customerId" DROP NOT NULL;

ALTER TABLE "PushSubscription"
ADD COLUMN "courierId" TEXT;

CREATE INDEX "PushSubscription_courierId_isActive_idx"
ON "PushSubscription"("courierId", "isActive");

ALTER TABLE "PushSubscription"
ADD CONSTRAINT "PushSubscription_courierId_fkey"
FOREIGN KEY ("courierId") REFERENCES "Courier"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PushSubscription"
ADD CONSTRAINT "PushSubscription_owner_check"
CHECK (
  ("customerId" IS NOT NULL AND "courierId" IS NULL)
  OR ("customerId" IS NULL AND "courierId" IS NOT NULL)
);
