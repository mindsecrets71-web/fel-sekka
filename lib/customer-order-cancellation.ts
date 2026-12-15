import { prisma } from "@/lib/db";

type CancellationResult =
  | {
      kind: "cancelled";
      status: { code: string; nameAr: string };
    }
  | { kind: "not-found" }
  | { kind: "not-cancellable" }
  | { kind: "not-configured" };

export async function cancelCustomerOrder(orderId: string, customerId: string) {
  const existingOrder = await prisma.order.findFirst({
    where: { id: orderId, customerId },
    select: { id: true, statusId: true, status: { select: { code: true } } },
  });
  if (!existingOrder) return { kind: "not-found" } as const;
  if (existingOrder.status.code !== "waiting_assignment") {
    return { kind: "not-cancellable" } as const;
  }

  const cancelledStatus = await prisma.orderStatus.findUnique({
    where: { code: "cancelled" },
    select: { id: true, code: true, nameAr: true },
  });
  if (!cancelledStatus) return { kind: "not-configured" } as const;

  return prisma.$transaction(async (transaction): Promise<CancellationResult> => {
    const currentOrder = await transaction.order.findFirst({
      where: { id: orderId, customerId },
      select: { id: true, statusId: true, status: { select: { code: true } } },
    });
    if (!currentOrder) return { kind: "not-found" };
    if (currentOrder.status.code !== "waiting_assignment") {
      return { kind: "not-cancellable" };
    }

    const updated = await transaction.order.updateMany({
      where: {
        id: orderId,
        customerId,
        statusId: currentOrder.statusId,
      },
      data: { statusId: cancelledStatus.id },
    });
    if (updated.count !== 1) return { kind: "not-cancellable" };

    const now = new Date();
    await transaction.orderStatusHistory.create({
      data: {
        orderId,
        statusId: cancelledStatus.id,
        note: "ألغى العميل الطلب.",
        createdAt: now,
      },
    });
    await transaction.orderEvent.create({
      data: {
        orderId,
        type: "CANCELLED",
        actor: "CUSTOMER",
        actorId: customerId,
        note: "ألغى العميل الطلب.",
        createdAt: now,
      },
    });
    await transaction.deliveryAssignment.updateMany({
      where: { orderId, releasedAt: null },
      data: { releasedAt: now },
    });

    return {
      kind: "cancelled",
      status: { code: cancelledStatus.code, nameAr: cancelledStatus.nameAr },
    };
  });
}
