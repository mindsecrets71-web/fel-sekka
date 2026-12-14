-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "assignedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "DeliveryAssignment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL DEFAULT 1,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),

    CONSTRAINT "DeliveryAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderEvent" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "actorId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DeliveryAssignment_orderId_idx" ON "DeliveryAssignment"("orderId");

-- CreateIndex
CREATE INDEX "DeliveryAssignment_courierId_assignedAt_idx" ON "DeliveryAssignment"("courierId", "assignedAt");

-- CreateIndex
CREATE INDEX "OrderEvent_orderId_createdAt_idx" ON "OrderEvent"("orderId", "createdAt");

-- AddForeignKey
ALTER TABLE "DeliveryAssignment" ADD CONSTRAINT "DeliveryAssignment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryAssignment" ADD CONSTRAINT "DeliveryAssignment_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "Courier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderEvent" ADD CONSTRAINT "OrderEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "OrderStatus" ("code", "nameAr", "isFinal", "sortOrder")
VALUES
    ('received', 'تم استلام الطلب', false, 1),
    ('waiting_assignment', 'في انتظار مندوب الشحن', false, 10),
    ('assigned', 'تم إسناد مندوب الشحن', false, 11),
    ('awaiting_customer', 'في انتظار رد العميل', false, 12),
    ('delivered', 'تم التوصيل', true, 4),
    ('failed', 'تعذر إتمام التوصيل', true, 13),
    ('disputed', 'الطلب قيد مراجعة الاعتراض', false, 14),
    ('escalated', 'تم تصعيد الطلب للمراجعة', false, 15),
    ('cancelled', 'تم إلغاء الطلب', true, 5)
ON CONFLICT ("code") DO NOTHING;

-- Order status is normalized through statusId, so use status IDs in the partial index.
DO $$
DECLARE
    active_status_ids TEXT;
BEGIN
    SELECT string_agg("id"::TEXT, ',')
    INTO active_status_ids
    FROM "OrderStatus"
    WHERE "code" IN (
        'assigned',
        'awaiting_customer',
        'disputed',
        'escalated',
        'courier_assigned',
        'picking_up',
        'picked_up',
        'in_transit',
        'delivering',
        'reviewing'
    );

    IF active_status_ids IS NULL THEN
        RAISE EXCEPTION 'Active order statuses are missing; cannot create courier constraint.';
    END IF;

    EXECUTE
        'CREATE UNIQUE INDEX one_active_order_per_courier ON "Order" ("courierId") ' ||
        'WHERE "courierId" IS NOT NULL AND "statusId" IN (' || active_status_ids || ')';
END $$;
