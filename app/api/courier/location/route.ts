import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { prisma } from "@/lib/db";

const locationSchema = z.object({
  orderId: z.string().uuid(),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

export async function POST(request: Request) {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "بيانات الموقع ليست بصيغة JSON صحيحة." },
        { status: 400 },
      );
    }

    const parsed = locationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات الموقع غير صالحة." }, { status: 400 });
    }

    const activeOrder = await prisma.order.findFirst({
      where: {
        id: parsed.data.orderId,
        courierId: access.courier.id,
        status: {
          is: { code: { in: ["assigned", "awaiting_customer"] } },
        },
      },
      select: { id: true },
    });
    if (!activeOrder) {
      return NextResponse.json(
        { error: "لا يوجد طلب نشط مطابق لهذا المندوب." },
        { status: 409 },
      );
    }

    await prisma.courierLocation.upsert({
      where: { orderId: activeOrder.id },
      create: {
        courierId: access.courier.id,
        orderId: activeOrder.id,
        lat: parsed.data.lat,
        lng: parsed.data.lng,
      },
      update: {
        lat: parsed.data.lat,
        lng: parsed.data.lng,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to update courier location:", error);
    return NextResponse.json({ error: "تعذر تحديث موقع المندوب." }, { status: 500 });
  }
}
