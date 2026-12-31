import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  buildMerchantOrderInboxWhere,
  getCairoDayStart,
  MERCHANT_ORDER_STATUS_FILTERS,
} from "@/lib/merchant-order-inbox";

type RouteContext = { params: Promise<{ token: string }> };

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(MERCHANT_ORDER_STATUS_FILTERS).default("all"),
  q: z.string().trim().max(100).default(""),
});

export async function GET(request: Request, { params }: RouteContext) {
  await connection();

  const query = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  if (!query.success) {
    return NextResponse.json(
      { error: "معايير البحث أو التصفح غير صالحة." },
      { status: 400 },
    );
  }

  try {
    const { token } = await params;
    const merchant = await prisma.merchant.findUnique({
      where: { token },
      select: {
        id: true,
        isActive: true,
        pickupArea: {
          select: {
            isActive: true,
            governorate: { select: { isActive: true } },
          },
        },
      },
    });

    if (!merchant?.isActive) {
      return NextResponse.json({ error: "رابط غير صالح." }, { status: 404 });
    }
    if (
      !merchant.pickupArea.isActive ||
      !merchant.pickupArea.governorate.isActive
    ) {
      return NextResponse.json(
        { error: "منطقة الاستلام غير متاحة حاليًا." },
        { status: 409 },
      );
    }

    const where = buildMerchantOrderInboxWhere(
      merchant.id,
      query.data.status,
      query.data.q,
    );
    const activeOrdersWhere = buildMerchantOrderInboxWhere(
      merchant.id,
      "in_progress",
      "",
    );
    const todayStart = getCairoDayStart();
    const skip = (query.data.page - 1) * query.data.pageSize;
    const [
      total,
      orders,
      todayOrders,
      inProgress,
      inProgressToday,
      deliveredToday,
    ] =
      await Promise.all([
        prisma.order.count({ where }),
        prisma.order.findMany({
          where,
          select: {
            id: true,
            orderNumber: true,
            createdAt: true,
            customerName: true,
            customerPhone: true,
            dropoffAreaName: true,
            dropoffGovernorateName: true,
            status: { select: { code: true, nameAr: true } },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip,
          take: query.data.pageSize,
        }),
        prisma.order.count({
          where: { merchantId: merchant.id, createdAt: { gte: todayStart } },
        }),
        prisma.order.count({ where: activeOrdersWhere }),
        prisma.order.count({
          where: {
            ...activeOrdersWhere,
            createdAt: { gte: todayStart },
          },
        }),
        prisma.order.count({
          where: {
            merchantId: merchant.id,
            courierReportedAt: { gte: todayStart },
            status: { is: { code: "delivered" } },
          },
        }),
      ]);

    return NextResponse.json(
      {
        orders: orders.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          createdAt: order.createdAt.toISOString(),
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          dropoffAreaName: order.dropoffAreaName,
          dropoffGovernorateName: order.dropoffGovernorateName,
          status: order.status,
        })),
        stats: { todayOrders, inProgress, inProgressToday, deliveredToday },
        pagination: {
          page: query.data.page,
          pageSize: query.data.pageSize,
          total,
          totalPages: Math.ceil(total / query.data.pageSize),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load merchant order inbox:", error);
    return NextResponse.json(
      { error: "تعذر تحميل سجل الطلبات." },
      { status: 500 },
    );
  }
}
