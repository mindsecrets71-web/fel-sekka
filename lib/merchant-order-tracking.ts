import type { Prisma } from "@prisma/client";

export type MerchantOrderTrackingPhase =
  | "new"
  | "assigned"
  | "picked_up"
  | "delivered"
  | "not_delivered"
  | "cancelled";

export function getMerchantOrderTrackingPhase(
  statusCode: string,
): MerchantOrderTrackingPhase {
  if (statusCode === "delivered") return "delivered";
  if (statusCode === "cancelled") return "cancelled";
  if (["failed", "rejected", "awaiting_customer", "not_delivered"].includes(statusCode)) {
    return "not_delivered";
  }
  if (["picked_up", "in_transit", "delivering"].includes(statusCode)) {
    return "picked_up";
  }
  if (
    ["assigned", "courier_assigned", "picking_up", "reviewing", "disputed", "escalated"].includes(
      statusCode,
    )
  ) {
    return "assigned";
  }
  return "new";
}

export function buildMerchantOrderTrackingWhere(
  merchantId: string,
  orderNumber: string,
): Prisma.OrderWhereInput {
  return { merchantId, orderNumber };
}
