import { NextResponse } from "next/server";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const [stats] = await prisma.$queryRaw<Array<{ deliveredToday: number }>>`
      SELECT COUNT(*)::int AS "deliveredToday"
      FROM "DeliveryReport"
      WHERE "courierId" = ${access.courier.id}
        AND "actor" = 'COURIER'
        AND "result" = 'DELIVERED'
        AND "createdAt" >= (
          (date_trunc('day', NOW() AT TIME ZONE 'Africa/Cairo')
          AT TIME ZONE 'Africa/Cairo')
          AT TIME ZONE 'UTC'
        )
    `;

    const failedReports = await prisma.$queryRaw<Array<{
      id: string;
      orderNumber: string;
      customerName: string;
      merchantName: string | null;
      reasonCode: string | null;
      notes: string | null;
      createdAt: Date;
    }>>`
      SELECT
        dr."id",
        o."orderNumber",
        COALESCE(o."customerName", c."fullName", 'عميل') AS "customerName",
        m."name" AS "merchantName",
        dr."reasonCode",
        dr."notes",
        dr."createdAt"
      FROM "DeliveryReport" dr
      JOIN "Order" o ON o."id" = dr."orderId"
      LEFT JOIN "Customer" c ON c."id" = o."customerId"
      LEFT JOIN "Merchant" m ON m."id" = o."merchantId"
      WHERE dr."courierId" = ${access.courier.id}
        AND dr."actor" = 'COURIER'
        AND dr."result" = 'NOT_DELIVERED'
        AND dr."createdAt" >= (
          (date_trunc('day', NOW() AT TIME ZONE 'Africa/Cairo')
          AT TIME ZONE 'Africa/Cairo')
          AT TIME ZONE 'UTC'
        )
      ORDER BY dr."createdAt" DESC
    `;

    const statusFailures = await prisma.$queryRaw<Array<{
      id: string;
      orderNumber: string;
      customerName: string;
      merchantName: string | null;
      createdAt: Date;
    }>>`
      SELECT DISTINCT
        o."id",
        o."orderNumber",
        COALESCE(o."customerName", c."fullName", 'عميل') AS "customerName",
        m."name" AS "merchantName",
        COALESCE(o."courierReportedAt", o."updatedAt") AS "createdAt"
      FROM "Order" o
      JOIN "OrderStatus" os ON os."id" = o."statusId"
      JOIN "DeliveryAssignment" da ON da."orderId" = o."id"
      LEFT JOIN "Customer" c ON c."id" = o."customerId"
      LEFT JOIN "Merchant" m ON m."id" = o."merchantId"
      WHERE da."courierId" = ${access.courier.id}
        AND os."code" IN ('awaiting_customer', 'failed')
        AND COALESCE(o."courierReportedAt", o."updatedAt") >= (
          (date_trunc('day', NOW() AT TIME ZONE 'Africa/Cairo')
          AT TIME ZONE 'Africa/Cairo')
          AT TIME ZONE 'UTC'
        )
    `;

    const failedByOrder = new Map<string, {
      id: string;
      orderNumber: string;
      customerName: string;
      merchantName: string | null;
      reasonCode: string | null;
      notes: string | null;
      createdAt: string;
    }>();

    for (const report of failedReports) {
      failedByOrder.set(report.orderNumber, {
        id: report.id,
        orderNumber: report.orderNumber,
        customerName: report.customerName,
        merchantName: report.merchantName,
        reasonCode: report.reasonCode,
        notes: report.notes,
        createdAt: report.createdAt.toISOString(),
      });
    }
    for (const order of statusFailures) {
      if (!failedByOrder.has(order.orderNumber)) {
        failedByOrder.set(order.orderNumber, {
          id: `status-${order.id}`,
          orderNumber: order.orderNumber,
          customerName: order.customerName,
          merchantName: order.merchantName,
          reasonCode: null,
          notes: null,
          createdAt: order.createdAt.toISOString(),
        });
      }
    }
    const failedOrders = Array.from(failedByOrder.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );

    return NextResponse.json(
      {
        deliveredToday: stats?.deliveredToday ?? 0,
        failedToday: failedOrders.length,
        notDeliveredToday: failedOrders.length,
        failedOrders,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load courier statistics:", error);
    return NextResponse.json({ error: "تعذر تحميل إحصائيات المندوب." }, { status: 500 });
  }
}
