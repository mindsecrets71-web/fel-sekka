import type { Prisma } from "@prisma/client";

export const MERCHANT_ORDER_STATUS_FILTERS = [
  "all",
  "new",
  "assigned",
  "in_transit",
  "in_progress",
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
    "awaiting_customer",
    "disputed",
    "escalated",
    "reviewing",
  ],
  in_transit: ["picked_up", "in_transit", "delivering"],
  in_progress: [
    "received",
    "waiting_assignment",
    "assigned",
    "courier_assigned",
    "picking_up",
    "picked_up",
    "in_transit",
    "delivering",
    "awaiting_customer",
    "disputed",
    "escalated",
    "reviewing",
  ],
  delivered: ["delivered"],
  not_delivered: ["failed", "rejected"],
  cancelled: ["cancelled"],
};

export function getCairoDayStart(now = new Date()): Date {
  const dateFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const timeFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const dateParts = Object.fromEntries(
    dateFormatter
      .formatToParts(now)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
  const localMidnightAsUtc = Date.UTC(
    dateParts.year,
    dateParts.month - 1,
    dateParts.day,
  );
  let result = localMidnightAsUtc;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const localParts = Object.fromEntries(
      timeFormatter
        .formatToParts(new Date(result))
        .filter((part) => part.type !== "literal")
        .map((part) => [part.type, Number(part.value)]),
    );
    const localTimeAsUtc = Date.UTC(
      localParts.year,
      localParts.month - 1,
      localParts.day,
      localParts.hour,
      localParts.minute,
      localParts.second,
    );
    result = localMidnightAsUtc - (localTimeAsUtc - result);
  }

  return new Date(result);
}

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
