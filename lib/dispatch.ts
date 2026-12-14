import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export const ACTIVE_COURIER_ORDER_STATUS_CODES = [
  "assigned",
  "awaiting_customer",
  "disputed",
  "escalated",
  "courier_assigned",
  "picking_up",
  "picked_up",
  "in_transit",
  "delivering",
  "reviewing",
] as const;

type DispatchResult = {
  assigned: boolean;
  courierId?: string;
  reason?: string;
};

type DispatchOrder = {
  id: string;
  courierId: string | null;
  statusId: number;
  status: { code: string };
};

function isRetryableDispatchConflict(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  if (error.code === "P2034" || error.code === "P2002") return true;
  return (
    error.code === "P2010" &&
    "meta" in error &&
    typeof error.meta === "object" &&
    error.meta !== null &&
    "code" in error.meta &&
    error.meta.code === "23505"
  );
}

async function lockOrder(
  transaction: Prisma.TransactionClient,
  orderId: string,
) {
  return transaction.$queryRaw<Array<{ id: string }>>`
    SELECT "id"
    FROM "Order"
    WHERE "id" = ${orderId}
    FOR UPDATE
  `;
}

async function moveOrderToWaitingAssignment(
  transaction: Prisma.TransactionClient,
  order: DispatchOrder,
  waitingStatusId: number,
  note: string,
) {
  if (order.status.code === "waiting_assignment") return;
  if (order.status.code !== "received") return;

  await transaction.order.update({
    where: { id: order.id },
    data: { statusId: waitingStatusId },
  });
  await transaction.orderStatusHistory.create({
    data: {
      orderId: order.id,
      statusId: waitingStatusId,
      note,
    },
  });
  await transaction.orderEvent.create({
    data: {
      orderId: order.id,
      type: "WAITING_ASSIGNMENT",
      actor: "SYSTEM",
      note,
    },
  });
}

async function persistWaitingAssignment(orderId: string): Promise<DispatchResult> {
  return prisma.$transaction(async (transaction) => {
    const locked = await lockOrder(transaction, orderId);
    if (locked.length === 0) {
      return { assigned: false, reason: "order-not-found" };
    }

    const order = await transaction.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        courierId: true,
        statusId: true,
        status: { select: { code: true } },
      },
    });
    if (!order) return { assigned: false, reason: "order-not-found" };
    if (order.status.code === "assigned" && order.courierId) {
      return { assigned: true, courierId: order.courierId };
    }

    const waitingStatus = await transaction.orderStatus.findUnique({
      where: { code: "waiting_assignment" },
      select: { id: true },
    });
    if (!waitingStatus) {
      throw new Error('Order status "waiting_assignment" is not configured.');
    }

    await moveOrderToWaitingAssignment(
      transaction,
      order,
      waitingStatus.id,
      "تعذر إسناد الطلب تلقائيًا؛ الطلب بانتظار مندوب.",
    );
    return { assigned: false, reason: "no-available-courier" };
  });
}

async function assignWithinTransaction(
  transaction: Prisma.TransactionClient,
  orderId: string,
): Promise<DispatchResult> {
  const locked = await lockOrder(transaction, orderId);
  if (locked.length === 0) {
    return { assigned: false, reason: "order-not-found" };
  }

  const order = await transaction.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      courierId: true,
      statusId: true,
      status: { select: { code: true } },
    },
  });
  if (!order) return { assigned: false, reason: "order-not-found" };
  if (order.status.code === "assigned" && order.courierId) {
    return { assigned: true, courierId: order.courierId };
  }
  if (!["received", "waiting_assignment"].includes(order.status.code)) {
    return { assigned: false, reason: "order-not-assignable" };
  }

  const assignedStatus = await transaction.orderStatus.findUnique({
    where: { code: "assigned" },
    select: { id: true },
  });
  const waitingStatus = await transaction.orderStatus.findUnique({
    where: { code: "waiting_assignment" },
    select: { id: true },
  });
  if (!assignedStatus || !waitingStatus) {
    throw new Error("Courier dispatch order statuses are not configured.");
  }

  const activeStatusCodes = Prisma.join([...ACTIVE_COURIER_ORDER_STATUS_CODES]);
  const couriers = await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT c."id"
    FROM "Courier" AS c
    WHERE c."isActive" = true
      AND c."isAvailable" = true
      AND c."lastSeenAt" IS NOT NULL
      AND c."lastSeenAt" > NOW() - INTERVAL '15 minutes'
      AND NOT EXISTS (
        SELECT 1
        FROM "Order" AS o
        INNER JOIN "OrderStatus" AS s ON s."id" = o."statusId"
        WHERE o."courierId" = c."id"
          AND s."code" IN (${activeStatusCodes})
      )
    ORDER BY (
      SELECT COUNT(*)
      FROM "Order" AS o2
      INNER JOIN "OrderStatus" AS s2 ON s2."id" = o2."statusId"
      WHERE o2."courierId" = c."id"
        AND s2."code" IN (${activeStatusCodes})
    ) ASC,
    (
      SELECT COUNT(*)
      FROM "DeliveryAssignment" AS da
      WHERE da."courierId" = c."id"
        AND da."assignedAt" >= (
          (date_trunc('day', NOW() AT TIME ZONE 'Africa/Cairo') AT TIME ZONE 'Africa/Cairo')
          AT TIME ZONE 'UTC'
        )
    ) ASC,
    c."id" ASC
    LIMIT 1
    FOR UPDATE OF c SKIP LOCKED
  `;

  const courier = couriers[0];
  if (!courier) {
    await moveOrderToWaitingAssignment(
      transaction,
      order,
      waitingStatus.id,
      "لا يوجد مندوب متاح حاليًا.",
    );
    return { assigned: false, reason: "no-available-courier" };
  }

  const assignedAt = new Date();
  const attemptNumber =
    (await transaction.deliveryAssignment.count({ where: { orderId } })) + 1;
  await transaction.order.update({
    where: { id: orderId },
    data: {
      statusId: assignedStatus.id,
      courierId: courier.id,
      assignedAt,
    },
  });
  await transaction.deliveryAssignment.create({
    data: { orderId, courierId: courier.id, attemptNumber, assignedAt },
  });
  await transaction.orderStatusHistory.create({
    data: {
      orderId,
      statusId: assignedStatus.id,
      note: "تم إسناد الطلب تلقائيًا إلى مندوب متاح.",
    },
  });
  await transaction.orderEvent.create({
    data: {
      orderId,
      type: "ASSIGNED",
      actor: "SYSTEM",
      actorId: courier.id,
      note: "تم إسناد الطلب تلقائيًا.",
    },
  });

  return { assigned: true, courierId: courier.id };
}

export async function assignOrderToCourier(orderId: string): Promise<DispatchResult> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(
        (transaction) => assignWithinTransaction(transaction, orderId),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (!isRetryableDispatchConflict(error)) {
        console.error("Courier assignment transaction failed:", error);
        return persistWaitingAssignment(orderId);
      }
      if (attempt === 2) {
        console.error("Courier assignment retries exhausted:", error);
        return persistWaitingAssignment(orderId);
      }
    }
  }

  return persistWaitingAssignment(orderId);
}

export async function retryWaitingAssignments(): Promise<number> {
  const orders = await prisma.order.findMany({
    where: { status: { is: { code: "waiting_assignment" } } },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  let assignedCount = 0;
  for (const order of orders) {
    const result = await assignOrderToCourier(order.id);
    if (result.assigned) assignedCount += 1;
  }

  return assignedCount;
}
