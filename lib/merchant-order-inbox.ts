import type { Prisma } from "@prisma/client";

export const MERCHANT_ORDER_STATUS_FILTERS = [
  "all",
  "new",
  "assigned",
  "in_transit",
  "delivered",
  "not_delivered",
  "cancelled",
] as const;

export type MerchantOrderStatusFilter =
  (typeof MERCHANT_ORDER_STATUS_FILTERS)[number];

const statusCodesByFilter: Record<
  Exclude<MerchantOrderStatusFilter, "all">,
  readonly string[]
> = {
  new: ["received", "waiting_assignment"],
  assigned: [
    "assigned",
    "courier_assigned",
    "picking_up",
    "picked_up",
    "awaiting_customer",
    "disputed",
    "escalated",
    "reviewing",
  ],
  in_transit: ["in_transit", "delivering"],
  delivered: ["delivered"],
  not_delivered: ["failed", "rejected"],
  cancelled: ["cancelled"],
};

export function buildMerchantOrderInboxWhere(
  merchantId: string,
  status: MerchantOrderStatusFilter,
  search: string,
): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = { merchantId };

  if (status !== "all") {
    where.status = {
      is: { code: { in: [...statusCodesByFilter[status]] } },
    };
  }

  const normalizedSearch = search.trim();
  if (normalizedSearch) {
    where.OR = [
      { orderNumber: { contains: normalizedSearch, mode: "insensitive" } },
      { customerName: { contains: normalizedSearch, mode: "insensitive" } },
      { customerPhone: { contains: normalizedSearch } },
      { dropoffAreaName: { contains: normalizedSearch, mode: "insensitive" } },
    ];
  }

  return where;
}
