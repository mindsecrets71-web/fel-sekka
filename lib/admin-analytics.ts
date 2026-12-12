import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

type DailyOrderRow = {
  day: string;
  count: bigint;
};

type DailyRevenueRow = {
  day: string;
  revenue: string;
};

export type AdminAnalyticsData = {
  summary: {
    totalOrders: number;
    activeOrders: number;
    revenueEgp: number;
    customerOrders: number;
    merchantOrders: number;
    merchants: number;
    customers: number;
  };
  daily: Array<{
    day: string;
    orderCount: number;
    revenueEgp: number;
  }>;
};

export async function getAdminAnalytics(): Promise<AdminAnalyticsData> {
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = new Date(todayUtc - 6 * DAY_IN_MILLISECONDS);
  const end = new Date(todayUtc + DAY_IN_MILLISECONDS);
  const days = Array.from({ length: 7 }, (_, index) =>
    new Date(start.getTime() + index * DAY_IN_MILLISECONDS).toISOString().slice(0, 10),
  );

  const [
    totalOrders,
    activeOrders,
    revenue,
    customerOrders,
    merchantOrders,
    merchants,
    customers,
    dailyOrders,
    dailyRevenue,
  ] = await Promise.all([
    prisma.order.count(),
    prisma.order.count({ where: { status: { is: { isFinal: false } } } }),
    prisma.order.aggregate({
      where: { status: { is: { code: "delivered" } } },
      _sum: { farePriceEgp: true },
    }),
    prisma.order.count({ where: { merchantId: null } }),
    prisma.order.count({ where: { merchantId: { not: null } } }),
    prisma.merchant.count(),
    prisma.customer.count({
      where: { NOT: { email: { endsWith: "@fel-sekka.invalid" } } },
    }),
    prisma.$queryRaw<DailyOrderRow[]>(Prisma.sql`
      SELECT
        to_char(date_trunc('day', o."createdAt"), 'YYYY-MM-DD') AS day,
        COUNT(*) AS count
      FROM "Order" AS o
      WHERE o."createdAt" >= ${start}
        AND o."createdAt" < ${end}
      GROUP BY 1
    `),
    prisma.$queryRaw<DailyRevenueRow[]>(Prisma.sql`
      SELECT
        to_char(date_trunc('day', history."createdAt"), 'YYYY-MM-DD') AS day,
        COALESCE(SUM(o."farePriceEgp"), 0)::text AS revenue
      FROM "OrderStatusHistory" AS history
      INNER JOIN "OrderStatus" AS status
        ON status.id = history."statusId"
      INNER JOIN "Order" AS o
        ON o.id = history."orderId"
       AND o."statusId" = history."statusId"
      WHERE status.code = 'delivered'
        AND history."createdAt" >= ${start}
        AND history."createdAt" < ${end}
      GROUP BY 1
    `),
  ]);

  const orderCountsByDay = new Map(
    dailyOrders.map((row) => [row.day, Number(row.count)]),
  );
  const revenueByDay = new Map(
    dailyRevenue.map((row) => [row.day, Number(row.revenue)]),
  );

  return {
    summary: {
      totalOrders,
      activeOrders,
      revenueEgp: revenue._sum.farePriceEgp?.toNumber() ?? 0,
      customerOrders,
      merchantOrders,
      merchants,
      customers,
    },
    daily: days.map((day) => ({
      day,
      orderCount: orderCountsByDay.get(day) ?? 0,
      revenueEgp: revenueByDay.get(day) ?? 0,
    })),
  };
}
