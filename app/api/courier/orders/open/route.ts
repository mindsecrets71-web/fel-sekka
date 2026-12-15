import { NextResponse } from "next/server";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { ACTIVE_COURIER_ORDER_STATUS_CODES } from "@/lib/dispatch";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    if (!access.courier.isAvailable) {
      return NextResponse.json(
        { orders: [] },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const activeOrder = await prisma.order.findFirst({
      where: {
        courierId: access.courier.id,
        status: { is: { code: { in: [...ACTIVE_COURIER_ORDER_STATUS_CODES] } } },
      },
      select: { id: true },
    });
    if (activeOrder) {
      return NextResponse.json(
        { orders: [] },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const orders = await prisma.order.findMany({
      where: {
        courierId: null,
        status: { is: { code: "waiting_assignment" } },
      },
      select: {
        id: true,
        orderNumber: true,
        createdAt: true,
        details: true,
        customerPhone: true,
        pickupGovernorateName: true,
        pickupAreaName: true,
        pickupAddress: true,
        pickupLatitude: true,
        pickupLongitude: true,
        pickupLat: true,
        pickupLng: true,
        dropoffGovernorateName: true,
        dropoffAreaName: true,
        dropoffAddress: true,
        dropoffLat: true,
        dropoffLng: true,
        customer: { select: { fullName: true, phone: true } },
        merchant: { select: { name: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(
      {
        orders: orders.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          createdAt: order.createdAt.toISOString(),
          customer: {
            name: order.customer.fullName ?? "عميل",
            phone: order.customerPhone ?? order.customer.phone,
          },
          merchantName: order.merchant?.name ?? null,
          pickupLatitude:
            order.pickupLatitude ??
            (order.pickupLat === null ? null : Number(order.pickupLat)),
          pickupLongitude:
            order.pickupLongitude ??
            (order.pickupLng === null ? null : Number(order.pickupLng)),
          pickupAreaName: order.pickupAreaName,
          governorateName: order.pickupGovernorateName,
          dropoffLatitude:
            order.dropoffLat === null ? null : Number(order.dropoffLat),
          dropoffLongitude:
            order.dropoffLng === null ? null : Number(order.dropoffLng),
          dropoffAreaName: order.dropoffAreaName,
          dropoffGovernorateName: order.dropoffGovernorateName,
          pickupAddress: order.pickupAddress ?? "",
          dropoffAddress: order.dropoffAddress ?? "",
          details: order.details,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load open courier orders:", error);
    return NextResponse.json({ error: "تعذر تحميل الطلبات المتاحة." }, { status: 500 });
  }
}
