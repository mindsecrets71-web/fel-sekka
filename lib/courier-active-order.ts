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
      createdAt: true,
      assignedAt: true,
      details: true,
      merchantId: true,
      customerName: true,
      customerPhone: true,
      pickupGovernorateName: true,
      pickupAreaName: true,
      pickupAddress: true,
      pickupLatitude: true,
      pickupLongitude: true,
      pickupLat: true,
      pickupLng: true,
      dropoffGovernorateName: true,
      dropoffAreaName: true,
      dropoffAddress: true,
      dropoffLat: true,
      dropoffLng: true,
      assignments: {
        where: { courierId },
        select: { assignedAt: true },
        orderBy: { assignedAt: "desc" },
        take: 1,
      },
      status: { select: { code: true, nameAr: true } },
      customer: { select: { fullName: true, phone: true } },
      merchant: { select: { name: true } },
    },
    orderBy: [{ assignedAt: "desc" }, { createdAt: "desc" }],
  });

  return order
    ? {
        id: order.id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt.toISOString(),
        assignedAt: (
          order.assignedAt ?? order.assignments[0]?.assignedAt
        )?.toISOString() ?? null,
        status: order.status,
        customer: {
          name: order.customer.fullName ?? "عميل",
          phone: order.customerPhone ?? order.customer.phone,
        },
        merchantId: order.merchantId,
        merchantName: order.merchant?.name ?? null,
        customerName: order.customerName ?? order.customer.fullName ?? "عميل",
        customerPhone: order.customerPhone ?? order.customer.phone,
        pickupLatitude:
          order.pickupLatitude ??
          (order.pickupLat === null ? null : Number(order.pickupLat)),
        pickupLongitude:
          order.pickupLongitude ??
          (order.pickupLng === null ? null : Number(order.pickupLng)),
        pickupAreaName: order.pickupAreaName,
        governorateName: order.pickupGovernorateName,
        dropoffLatitude:
          order.dropoffLat === null ? null : Number(order.dropoffLat),
        dropoffLongitude:
          order.dropoffLng === null ? null : Number(order.dropoffLng),
        dropoffAreaName: order.dropoffAreaName,
        dropoffGovernorateName: order.dropoffGovernorateName,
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
      }
    : null;
}
