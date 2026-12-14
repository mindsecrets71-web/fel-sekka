-- AlterTable
ALTER TABLE "Courier" ADD COLUMN     "isAvailable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastSeenAt" TIMESTAMP(3),
ADD COLUMN     "passwordHash" TEXT,
ADD COLUMN     "username" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "CourierAvailabilityEvent" (
    "id" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "isAvailable" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourierAvailabilityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourierAvailabilityEvent_courierId_createdAt_idx" ON "CourierAvailabilityEvent"("courierId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Courier_username_key" ON "Courier"("username");

-- AddForeignKey
ALTER TABLE "CourierAvailabilityEvent" ADD CONSTRAINT "CourierAvailabilityEvent_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "Courier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
