import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveCustomerAccess } from "@/lib/customer-session";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { canCancelCustomerOrder } from "@/lib/order-workflow";
import { prisma } from "@/lib/db";

const cancelOrderSchema = z.object({ status: z.literal("cancelled") }).strict();

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/orders/[orderId]">,
) {
  try {
    const access = await getActiveCustomerAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { orderId } = await context.params;
    const parsedId = z.string().uuid().safeParse(orderId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "رقم الطلب غير صالح." }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات الإلغاء ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = cancelOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "طلب الإلغاء غير صالح." }, { status: 400 });
    }

    const order = await prisma.order.findFirst({
      where: { id: parsedId.data, customerId: access.customer.id },
      select: {
        id: true,
        statusId: true,
        status: { select: { code: true } },
      },
    });
    if (!order) {
      return NextResponse.json({ error: "الطلب غير موجود ضمن طلبات حسابك." }, { status: 404 });
    }
    if (!canCancelCustomerOrder(order.status.code)) {
      return NextResponse.json(
        { error: "لا يمكن إلغاء الطلب بعد بدء تنفيذه." },
        { status: 409 },
      );
    }

    const cancelledStatus = await prisma.orderStatus.findUnique({
      where: { code: parsed.data.status },
      select: { id: true, code: true, nameAr: true },
    });
    if (!cancelledStatus) {
      return NextResponse.json({ error: "حالة إلغاء الطلب غير مهيأة." }, { status: 503 });
    }

    const updated = await prisma.$transaction(async (transaction) => {
      const result = await transaction.order.updateMany({
        where: {
          id: order.id,
          customerId: access.customer.id,
          statusId: order.statusId,
        },
        data: { statusId: cancelledStatus.id },
      });
      if (result.count !== 1) return false;

      await transaction.orderStatusHistory.create({
        data: {
          orderId: order.id,
          statusId: cancelledStatus.id,
          note: "ألغى العميل الطلب",
        },
      });
      await transaction.orderEvent.create({
        data: {
          orderId: order.id,
          type: "STATUS_CHANGED",
          actor: "CUSTOMER",
          actorId: access.customer.id,
          note: "ألغى العميل الطلب.",
        },
      });
      await transaction.deliveryAssignment.updateMany({
        where: { orderId: order.id, releasedAt: null },
        data: { releasedAt: new Date() },
      });
      return true;
    });

    if (!updated) {
      return NextResponse.json(
        { error: "تغيرت حالة الطلب. حدّث الصفحة ثم حاول مرة أخرى." },
        { status: 409 },
      );
    }

    return NextResponse.json({
      status: { code: cancelledStatus.code, nameAr: cancelledStatus.nameAr },
    });
  } catch (error) {
    console.error("Failed to cancel customer order:", error);
    return NextResponse.json({ error: "تعذر إلغاء الطلب." }, { status: 500 });
  }
}
