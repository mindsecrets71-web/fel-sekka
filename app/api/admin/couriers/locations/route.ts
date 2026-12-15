import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "غير مصرح." }, { status: 401 });
    }

    const orders = await prisma.order.findMany({
      where: {
        courierId: { not: null },
        status: {
          is: { code: { in: ["assigned", "awaiting_customer"] } },
        },
        location: { isNot: null },
      },
      select: {
        id: true,
        orderNumber: true,
        courierId: true,
        courier: {
          select: { username: true },
        },
        location: {
          select: {
            lat: true,
            lng: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const locations = orders.flatMap((order) => {
      if (!order.courierId || !order.courier || !order.location) return [];
      return [
        {
          courierId: order.courierId,
          username: order.courier.username,
          orderId: order.id,
          orderNumber: order.orderNumber,
          lat: order.location.lat,
          lng: order.location.lng,
          updatedAt: order.location.updatedAt.toISOString(),
        },
      ];
    });

    return NextResponse.json(
      { locations },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load courier locations:", error);
    return NextResponse.json(
      { error: "تعذر تحميل مواقع المندوبين." },
      { status: 500 },
    );
  }
}
