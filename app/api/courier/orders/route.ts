import { NextResponse } from "next/server";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { ACTIVE_COURIER_ORDER_STATUS_CODES } from "@/lib/dispatch";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const view = new URL(request.url).searchParams.get("view");
    if (view !== "active") {
      return NextResponse.json({ error: "قيمة العرض غير مدعومة." }, { status: 400 });
    }

    const order = await prisma.order.findFirst({
      where: {
        courierId: access.courier.id,
        status: { is: { code: { in: [...ACTIVE_COURIER_ORDER_STATUS_CODES] } } },
      },
      select: {
        id: true,
        orderNumber: true,
        assignedAt: true,
        details: true,
        customerPhone: true,
        pickupGovernorateName: true,
        pickupAreaName: true,
        pickupAddress: true,
        dropoffGovernorateName: true,
        dropoffAreaName: true,
        dropoffAddress: true,
        farePriceEgp: true,
        status: { select: { code: true, nameAr: true } },
        customer: { select: { fullName: true, phone: true } },
      },
      orderBy: [{ assignedAt: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json(
      {
        order: order
          ? {
              id: order.id,
              orderNumber: order.orderNumber,
              assignedAt: order.assignedAt?.toISOString() ?? null,
              status: order.status,
              customer: {
                name: order.customer.fullName,
                phone: order.customerPhone ?? order.customer.phone,
              },
              pickupAddress: [
                order.pickupAddress,
                order.pickupAreaName,
                order.pickupGovernorateName,
              ]
                .filter(Boolean)
                .join("، "),
              dropoffAddress: [
                order.dropoffAddress,
                order.dropoffAreaName,
                order.dropoffGovernorateName,
              ]
                .filter(Boolean)
                .join("، "),
              details: order.details,
              amountEgp: order.farePriceEgp?.toString() ?? null,
            }
          : null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load courier's active order:", error);
    return NextResponse.json({ error: "تعذر تحميل الطلب النشط." }, { status: 500 });
  }
}
