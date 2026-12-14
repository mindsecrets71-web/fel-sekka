import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { canAdvanceOrderStatus, ORDER_STATUS_STEPS } from "@/lib/order-workflow";
import { prisma } from "@/lib/db";
import { recordOrderNotification } from "@/lib/order-notifications";

const updateOrderSchema = z
  .object({
    statusCode: z
      .string()
      .refine((code) => ORDER_STATUS_STEPS.some((step) => step.code === code)),
    courierId: z.string().uuid().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const activeOrderStatusCodes = new Set([
  "assigned",
  "awaiting_customer",
  "disputed",
  "escalated",
  "courier_assigned",
  "picking_up",
  "picked_up",
  "in_transit",
  "delivering",
  "reviewing",
]);

function getOrderEventType(statusCode: string) {
  switch (statusCode) {
    case "delivered":
      return "DELIVERED";
    case "failed":
      return "FAILED";
    case "disputed":
      return "DISPUTED";
    case "escalated":
      return "ESCALATED";
    default:
      return "STATUS_CHANGED";
  }
}

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/admin/orders/[orderId]">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة الطلبات." }, { status: 403 });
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
      return NextResponse.json({ error: "بيانات تحديث الطلب ليست JSON صحيحة." }, { status: 400 });
    }

    const parsed = updateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "تحقق من الحالة والمندوب المحددين." }, { status: 400 });
    }

    const currentOrder = await prisma.order.findUnique({
      where: { id: parsedId.data },
      select: {
        id: true,
        statusId: true,
        courierId: true,
        status: { select: { code: true } },
      },
    });
    if (!currentOrder) {
      return NextResponse.json({ error: "الطلب غير موجود." }, { status: 404 });
    }

    const nextStatus = await prisma.orderStatus.findUnique({
      where: { code: parsed.data.statusCode },
      select: { id: true, code: true },
    });
    if (!nextStatus) {
      return NextResponse.json({ error: "حالات الطلب غير مهيأة بعد." }, { status: 503 });
    }

    const courierId = parsed.data.courierId ?? currentOrder.courierId;
    if (!canAdvanceOrderStatus(currentOrder.status.code, nextStatus.code)) {
      return NextResponse.json(
        { error: "لا يمكن تخطي مراحل سير الطلب أو الرجوع إلى مرحلة سابقة." },
        { status: 409 },
      );
    }

    if (
      parsed.data.courierId &&
      nextStatus.code !== "courier_assigned" &&
      parsed.data.courierId !== currentOrder.courierId
    ) {
      return NextResponse.json(
        { error: "لا يمكن تغيير المندوب خارج مرحلة تعيين المندوب." },
        { status: 409 },
      );
    }

    if (parsed.data.courierId) {
      const activeCourier = courierId
        ? await prisma.courier.findFirst({
            where: { id: courierId, isActive: true },
            select: { id: true },
          })
        : null;
      if (!activeCourier) {
        return NextResponse.json({ error: "المندوب المحدد غير نشط أو غير موجود." }, { status: 400 });
      }
    }

    const updateResult = await prisma.$transaction(async (transaction) => {
      const changed = await transaction.order.updateMany({
        where: { id: currentOrder.id, statusId: currentOrder.statusId },
        data: {
          statusId: nextStatus.id,
          courierId,
        },
      });
      if (changed.count !== 1) return { updated: false };

      await transaction.orderStatusHistory.create({
        data: {
          orderId: currentOrder.id,
          statusId: nextStatus.id,
          changedByAdminId: admin.id,
          note: parsed.data.note || null,
        },
      });
      await transaction.orderEvent.create({
        data: {
          orderId: currentOrder.id,
          type: getOrderEventType(nextStatus.code),
          actor: "ADMIN",
          actorId: admin.id,
          note: parsed.data.note || null,
        },
      });
      if (!activeOrderStatusCodes.has(nextStatus.code)) {
        await transaction.deliveryAssignment.updateMany({
          where: { orderId: currentOrder.id, releasedAt: null },
          data: { releasedAt: new Date() },
        });
      }
      return { updated: true };
    });

    if (!updateResult.updated) {
      return NextResponse.json(
        { error: "تغيرت حالة الطلب أثناء التحديث. حدّث القائمة ثم أعد المحاولة." },
        { status: 409 },
      );
    }

    const notification = await recordOrderNotification(currentOrder.id, nextStatus.code);
    return NextResponse.json({
      statusCode: nextStatus.code,
      notificationStatus: notification.status,
      notificationWarning: notification.warning,
    });
  } catch (error) {
    console.error("Failed to update admin order:", error);
    return NextResponse.json({ error: "تعذر تحديث حالة الطلب." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: RouteContext<"/api/admin/orders/[orderId]">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية حذف الطلبات." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { orderId } = await context.params;
    const parsedId = z.string().uuid().safeParse(orderId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "رقم الطلب غير صالح." }, { status: 400 });
    }

    const deleted = await prisma.order.deleteMany({
      where: { id: parsedId.data },
    });
    if (deleted.count !== 1) {
      return NextResponse.json({ error: "الطلب غير موجود." }, { status: 404 });
    }

    return NextResponse.json({ message: "تم حذف الطلب نهائيًا." });
  } catch (error) {
    console.error("Failed to delete admin order:", error);
    return NextResponse.json({ error: "تعذر حذف الطلب." }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: RouteContext<"/api/admin/orders/[orderId]">,
) {
  return PATCH(request, context);
}
