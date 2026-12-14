import { ACTIVE_COURIER_ORDER_STATUS_CODES } from "@/lib/dispatch";
import { prisma } from "@/lib/db";

export async function getCourierActiveOrder(courierId: string) {
  const order = await prisma.order.findFirst({
    where: {
      courierId,
      status: { is: { code: { in: [...ACTIVE_COURIER_ORDER_STATUS_CODES] } } },
    },
    select: {
      id: true,
      orderNumber: true,
      assignedAt: true,
      details: true,
      customerPhone: true,
      pickupGovernorateName: true,
      pickupAreaName: true,
      pickupAddress: true,
      dropoffGovernorateName: true,
      dropoffAreaName: true,
      dropoffAddress: true,
      farePriceEgp: true,
      assignments: {
        where: { courierId },
        select: { assignedAt: true },
        orderBy: { assignedAt: "desc" },
        take: 1,
      },
      status: { select: { code: true, nameAr: true } },
      customer: { select: { fullName: true, phone: true } },
    },
    orderBy: [{ assignedAt: "desc" }, { createdAt: "desc" }],
  });

  return order
    ? {
        id: order.id,
        orderNumber: order.orderNumber,
        assignedAt: (
          order.assignedAt ?? order.assignments[0]?.assignedAt
        )?.toISOString() ?? null,
        status: order.status,
        customer: {
          name: order.customer.fullName ?? "عميل",
          phone: order.customerPhone ?? order.customer.phone,
        },
        pickupAddress: [
          order.pickupAddress,
          order.pickupAreaName,
          order.pickupGovernorateName,
        ]
          .filter(Boolean)
          .join("، "),
        dropoffAddress: [
          order.dropoffAddress,
          order.dropoffAreaName,
          order.dropoffGovernorateName,
        ]
          .filter(Boolean)
          .join("، "),
        details: order.details,
        amountEgp: order.farePriceEgp?.toString() ?? null,
      }
    : null;
}
