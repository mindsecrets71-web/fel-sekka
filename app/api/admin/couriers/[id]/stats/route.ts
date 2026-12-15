import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ id: string }> };

type CourierStatsRow = {
  assignedTotal: number;
  completed: number;
  failed: number;
  pending: number;
  customerUnreachable: number;
  averageDeliverySeconds: number | null;
  averageRating: number | null;
  ratingCount: number;
};

type DailyCompletedRow = { date: string; completed: number };

export async function GET(request: Request, context: RouteContext) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية عرض إحصائيات المندوب." }, { status: 403 });
    }

    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "معرّف المندوب غير صالح." }, { status: 400 });
    }

    const url = new URL(request.url);
    const rawDays = url.searchParams.get("days") ?? "30";
    const parsedDays = z.coerce.number().int().min(1).max(90).safeParse(rawDays);
    if (!parsedDays.success) {
      return NextResponse.json({ error: "عدد الأيام يجب أن يكون بين 1 و90." }, { status: 400 });
    }
    const days = parsedDays.data;
    const courier = await prisma.courier.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!courier) {
      return NextResponse.json({ error: "المندوب غير موجود." }, { status: 404 });
    }

    const [statsRows, dailyCompleted] = await Promise.all([
      prisma.$queryRaw<CourierStatsRow[]>`
        WITH bounds AS (
          SELECT
            ((NOW() AT TIME ZONE 'Africa/Cairo')::date - ${days - 1}) AS "firstDay",
            (
              (
                ((NOW() AT TIME ZONE 'Africa/Cairo')::date - ${days - 1})::timestamp
                AT TIME ZONE 'Africa/Cairo'
              ) AT TIME ZONE 'UTC'
            ) AS "since"
        ),
        assignment_stats AS (
          SELECT COUNT(*)::int AS total
          FROM "DeliveryAssignment" assignment
          CROSS JOIN bounds
          WHERE assignment."courierId" = ${id}
            AND assignment."assignedAt" >= bounds."since"
        ),
        report_stats AS (
          SELECT
            COUNT(*) FILTER (WHERE report."result" = 'DELIVERED')::int AS completed,
            COUNT(*) FILTER (
              WHERE report."result" = 'NOT_DELIVERED'
                AND report."reasonCode" = 'CUSTOMER_UNREACHABLE'
            )::int AS unreachable
          FROM "DeliveryReport" report
          CROSS JOIN bounds
          WHERE report."courierId" = ${id}
            AND report."actor" = 'COURIER'
            AND report."createdAt" >= bounds."since"
        ),
        failed_orders AS (
          SELECT report."orderId" AS id
          FROM "DeliveryReport" report
          CROSS JOIN bounds
          WHERE report."courierId" = ${id}
            AND report."actor" = 'COURIER'
            AND report."result" = 'NOT_DELIVERED'
            AND report."createdAt" >= bounds."since"
          UNION
          SELECT order_row."id"
          FROM "Order" order_row
          JOIN "OrderStatus" status ON status."id" = order_row."statusId"
          JOIN "DeliveryAssignment" assignment ON assignment."orderId" = order_row."id"
          CROSS JOIN bounds
          WHERE assignment."courierId" = ${id}
            AND assignment."assignedAt" >= bounds."since"
            AND order_row."updatedAt" >= bounds."since"
            AND status."code" = 'failed'
        ),
        pending_stats AS (
          SELECT COUNT(DISTINCT order_row."id")::int AS pending
          FROM "Order" order_row
          JOIN "OrderStatus" status ON status."id" = order_row."statusId"
          CROSS JOIN bounds
          WHERE status."code" IN ('awaiting_customer', 'disputed', 'escalated')
            AND order_row."updatedAt" >= bounds."since"
            AND (
              order_row."courierId" = ${id}
              OR EXISTS (
                SELECT 1
                FROM "DeliveryAssignment" assignment
                WHERE assignment."orderId" = order_row."id"
                  AND assignment."courierId" = ${id}
                  AND assignment."assignedAt" >= bounds."since"
              )
            )
        ),
        delivery_stats AS (
          SELECT AVG(
            EXTRACT(EPOCH FROM (order_row."courierReportedAt" - order_row."assignedAt"))
          )::float8 AS average_seconds
          FROM "Order" order_row
          JOIN "OrderStatus" status ON status."id" = order_row."statusId"
          CROSS JOIN bounds
          WHERE order_row."courierId" = ${id}
            AND status."code" = 'delivered'
            AND order_row."assignedAt" IS NOT NULL
            AND order_row."courierReportedAt" >= bounds."since"
        ),
        rating_stats AS (
          SELECT AVG(rating."stars")::float8 AS average, COUNT(*)::int AS total
          FROM "Rating" rating
          CROSS JOIN bounds
          WHERE rating."courierId" = ${id}
            AND rating."stars" IS NOT NULL
            AND rating."createdAt" >= bounds."since"
        )
        SELECT
          assignment_stats.total AS "assignedTotal",
          report_stats.completed AS completed,
          (SELECT COUNT(*)::int FROM failed_orders) AS failed,
          pending_stats.pending AS pending,
          report_stats.unreachable AS "customerUnreachable",
          delivery_stats.average_seconds AS "averageDeliverySeconds",
          rating_stats.average AS "averageRating",
          rating_stats.total AS "ratingCount"
        FROM assignment_stats
        CROSS JOIN report_stats
        CROSS JOIN pending_stats
        CROSS JOIN delivery_stats
        CROSS JOIN rating_stats
      `,
      prisma.$queryRaw<DailyCompletedRow[]>`
        WITH bounds AS (
          SELECT
            ((NOW() AT TIME ZONE 'Africa/Cairo')::date - ${days - 1}) AS "firstDay",
            (NOW() AT TIME ZONE 'Africa/Cairo')::date AS "today",
            (
              (
                ((NOW() AT TIME ZONE 'Africa/Cairo')::date - ${days - 1})::timestamp
                AT TIME ZONE 'Africa/Cairo'
              ) AT TIME ZONE 'UTC'
            ) AS "since"
        ),
        daily AS (
          SELECT
            (
              (report."createdAt" AT TIME ZONE 'UTC')
              AT TIME ZONE 'Africa/Cairo'
            )::date AS day,
            COUNT(*)::int AS completed
          FROM "DeliveryReport" report
          CROSS JOIN bounds
          WHERE report."courierId" = ${id}
            AND report."actor" = 'COURIER'
            AND report."result" = 'DELIVERED'
            AND report."createdAt" >= bounds."since"
          GROUP BY day
        )
        SELECT
          TO_CHAR(days.day, 'YYYY-MM-DD') AS date,
          COALESCE(daily.completed, 0)::int AS completed
        FROM bounds
        CROSS JOIN generate_series(
          bounds."firstDay"::timestamp,
          bounds."today"::timestamp,
          INTERVAL '1 day'
        ) AS days(day)
        LEFT JOIN daily ON daily.day = days.day::date
        ORDER BY days.day
      `,
    ]);

    const stats = statsRows[0];
    if (!stats) {
      throw new Error("Courier statistics query returned no result.");
    }
    const successRatePercent = stats.assignedTotal
      ? (stats.completed / stats.assignedTotal) * 100
      : 0;
    const customerUnreachableRatePercent = stats.assignedTotal
      ? (stats.customerUnreachable / stats.assignedTotal) * 100
      : 0;

    return NextResponse.json(
      {
        days,
        assignedTotal: stats.assignedTotal,
        completed: stats.completed,
        failed: stats.failed,
        pending: stats.pending,
        successRatePercent: Math.round(successRatePercent * 10) / 10,
        averageDeliveryMinutes:
          stats.averageDeliverySeconds === null
            ? null
            : Math.round((stats.averageDeliverySeconds / 60) * 10) / 10,
        customerUnreachable: stats.customerUnreachable,
        customerUnreachableRatePercent:
          Math.round(customerUnreachableRatePercent * 10) / 10,
        averageRating: stats.averageRating,
        ratingCount: stats.ratingCount,
        dailyCompleted,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load courier statistics:", error);
    return NextResponse.json({ error: "تعذر تحميل إحصائيات المندوب." }, { status: 500 });
  }
}
