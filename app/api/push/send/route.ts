import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import {
  dispatchOrderNotification,
  isWebPushConfigured,
} from "@/lib/order-notifications";
import { getOrderNotificationMessage } from "@/lib/order-notification-messages";

const sendNotificationSchema = z
  .object({ orderId: z.string().uuid() })
  .strict();

export async function POST(request: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إرسال الإشعارات." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }
    if (!isWebPushConfigured()) {
      return NextResponse.json({ error: "خدمة الإشعارات غير مهيأة بعد." }, { status: 503 });
    }

    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات الإشعار ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = sendNotificationSchema.safeParse(input);
    if (!parsed.success) {
      return NextResponse.json({ error: "رقم الطلب غير صالح." }, { status: 400 });
    }

    const order = await prisma.order.findUnique({
      where: { id: parsed.data.orderId },
      select: { id: true, status: { select: { code: true } } },
    });
    if (!order) {
      return NextResponse.json({ error: "الطلب غير موجود." }, { status: 404 });
    }

    const statusCode = order.status.code;
    if (!getOrderNotificationMessage(statusCode)) {
      return NextResponse.json(
        { error: "لا يوجد إشعار مخصص لحالة الطلب الحالية." },
        { status: 409 },
      );
    }

    const event = await prisma.orderNotificationEvent.upsert({
      where: {
        orderId_statusCode: { orderId: order.id, statusCode },
      },
      create: { orderId: order.id, statusCode },
      update: {},
      select: { id: true },
    });
    const status = await dispatchOrderNotification(event.id);

    return NextResponse.json({ status });
  } catch (error) {
    console.error("Failed to send admin-requested order notification:", error);
    return NextResponse.json({ error: "تعذر إرسال الإشعار." }, { status: 500 });
  }
}
