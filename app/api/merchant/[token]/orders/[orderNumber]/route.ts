import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildMerchantOrderTrackingWhere } from "@/lib/merchant-order-tracking";

type RouteContext = {
  params: Promise<{ token: string; orderNumber: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  await connection();

  try {
    const { token, orderNumber } = await params;
    const merchant = await prisma.merchant.findUnique({
      where: { token },
      select: { id: true, name: true, isActive: true },
    });

    if (!merchant?.isActive) {
      return NextResponse.json({ error: "رابط غير صالح." }, { status: 404 });
    }

    const order = await prisma.order.findFirst({
      where: buildMerchantOrderTrackingWhere(merchant.id, orderNumber),
      select: {
        orderNumber: true,
        createdAt: true,
        updatedAt: true,
        status: { select: { code: true, nameAr: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ error: "الطلب غير موجود ضمن طلبات هذا المحل." }, { status: 404 });
    }

    return NextResponse.json(
      {
        merchantName: merchant.name,
        order: {
          orderNumber: order.orderNumber,
          createdAt: order.createdAt.toISOString(),
          updatedAt: order.updatedAt.toISOString(),
          status: order.status,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load merchant order tracking:", error);
    return NextResponse.json({ error: "تعذر تحميل حالة الطلب." }, { status: 500 });
  }
}
