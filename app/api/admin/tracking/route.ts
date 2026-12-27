import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { mergeOrderTimeline } from "@/lib/admin-order-tracking";
import { prisma } from "@/lib/db";

const trackingQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  limit: z.coerce.number().int().min(1).max(100),
  status: z.string().trim().min(1).max(100).optional(),
  orderId: z.string().uuid().optional(),
  since: z.iso.datetime({ offset: true }).optional(),
});

const orderSummarySelect = {
  id: true,
  orderNumber: true,
  customerName: true,
  updatedAt: true,
  customer: { select: { fullName: true } },
  courier: { select: { fullName: true } },
  status: { select: { code: true } },
  events: {
    select: {
      id: true,
      type: true,
      actor: true,
      actorId: true,
      note: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" as const },
    take: 1,
  },
};

function serializeOrderSummary(order: {
  id: string;
  orderNumber: string;
  customerName: string | null;
  updatedAt: Date;
  customer: { fullName: string | null };
  courier: { fullName: string } | null;
  status: { code: string };
  events: Array<{
    id: string;
    type: string;
    actor: string;
    actorId: string | null;
    note: string | null;
    createdAt: Date;
  }>;
}) {
  const lastEvent = order.events[0];

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName ?? order.customer.fullName,
    courierName: order.courier?.fullName ?? null,
    statusCode: order.status.code,
    updatedAt: order.updatedAt.toISOString(),
    lastEvent: lastEvent
      ? {
          ...lastEvent,
          createdAt: lastEvent.createdAt.toISOString(),
        }
      : null,
  };
}

export async function GET(request: Request) {
  await connection();

  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json(
        { error: "ليس لديك صلاحية متابعة الطلبات." },
        { status: 403 },
      );
    }

    const searchParams = new URL(request.url).searchParams;
    const parsedQuery = trackingQuerySchema.safeParse({
      page: searchParams.get("page") ?? "1",
      limit: searchParams.get("limit") ?? "20",
      status: searchParams.get("status") ?? undefined,
      orderId: searchParams.get("orderId") ?? undefined,
      since: searchParams.get("since") ?? undefined,
    });
    if (!parsedQuery.success) {
      return NextResponse.json(
        { error: "معاملات تتبع الطلبات غير صالحة." },
        { status: 400 },
      );
    }

    const { page, limit, status, orderId, since } = parsedQuery.data;
    if (status) {
      const knownStatus = await prisma.orderStatus.findUnique({
        where: { code: status },
        select: { code: true },
      });
      if (!knownStatus) {
        return NextResponse.json(
          { error: "حالة الطلب المحددة غير موجودة." },
          { status: 400 },
        );
      }
    }

    if (orderId) {
      const order = await prisma.order.findFirst({
        where: {
          id: orderId,
          ...(status ? { status: { is: { code: status } } } : {}),
        },
        select: orderSummarySelect,
      });
      if (!order) {
        return NextResponse.json({ error: "الطلب غير موجود." }, { status: 404 });
      }

      const [events, history] = await Promise.all([
        prisma.orderEvent.findMany({
          where: { orderId },
          select: {
            id: true,
            orderId: true,
            type: true,
            actor: true,
            actorId: true,
            note: true,
            createdAt: true,
          },
        }),
        prisma.orderStatusHistory.findMany({
          where: { orderId },
          select: {
            id: true,
            orderId: true,
            statusId: true,
            changedByAdminId: true,
            note: true,
            createdAt: true,
            status: { select: { code: true, nameAr: true } },
            admin: { select: { email: true } },
          },
        }),
      ]);

      return NextResponse.json(
        {
          orders: [serializeOrderSummary(order)],
          events: mergeOrderTimeline(events, history),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const skip = (page - 1) * limit;
    if (!Number.isSafeInteger(skip)) {
      return NextResponse.json(
        { error: "رقم الصفحة المحدد كبير جدًا." },
        { status: 400 },
      );
    }

    const where = {
      ...(status ? { status: { is: { code: status } } } : {}),
      ...(since ? { updatedAt: { gte: new Date(since) } } : {}),
    };
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        select: orderSummarySelect,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    return NextResponse.json(
      {
        orders: orders.map(serializeOrderSummary),
        events: [],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load admin order tracking:", error);
    return NextResponse.json(
      { error: "تعذر تحميل بيانات تتبع الطلبات." },
      { status: 500 },
    );
  }
}
