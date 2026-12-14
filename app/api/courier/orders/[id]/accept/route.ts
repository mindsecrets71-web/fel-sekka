import { NextResponse } from "next/server";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { ACTIVE_COURIER_ORDER_STATUS_CODES } from "@/lib/dispatch";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ id: string }> };

type AcceptResult =
  | { kind: "accepted"; orderNumber: string; assignedAt: string }
  | { kind: "not-found" }
  | { kind: "order-taken" }
  | { kind: "order-unavailable" }
  | { kind: "not-available" }
  | { kind: "active-order" };

function isActiveOrderUniqueConflict(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  ) {
    return true;
  }

  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    error.code !== "P2010" ||
    !("meta" in error) ||
    typeof error.meta !== "object" ||
    error.meta === null
  ) {
    return false;
  }

  return (
    "code" in error.meta &&
    error.meta.code === "23505" &&
    "message" in error.meta &&
    typeof error.meta.message === "string" &&
    error.meta.message.includes("one_active_order_per_courier")
  );
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { id: orderId } = await context.params;
    let result: AcceptResult;

    try {
      result = await prisma.$transaction(async (transaction) => {
        const lockedOrder = await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Order"
          WHERE "id" = ${orderId}
          FOR UPDATE
        `;
        if (lockedOrder.length === 0) return { kind: "not-found" };

        const order = await transaction.order.findUnique({
          where: { id: orderId },
          select: {
            orderNumber: true,
            courierId: true,
            status: { select: { code: true } },
          },
        });
        if (!order) return { kind: "not-found" };
        if (order.courierId) {
          return order.courierId === access.courier.id
            ? { kind: "active-order" }
            : { kind: "order-taken" };
        }
        if (order.status.code !== "waiting_assignment") {
          return { kind: "order-unavailable" };
        }

        const lockedCourier = await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Courier"
          WHERE "id" = ${access.courier.id}
            AND "isActive" = true
            AND "isAvailable" = true
          FOR UPDATE
        `;
        if (lockedCourier.length === 0) return { kind: "not-available" };

        const activeOrder = await transaction.order.findFirst({
          where: {
            courierId: access.courier.id,
            status: { is: { code: { in: [...ACTIVE_COURIER_ORDER_STATUS_CODES] } } },
          },
          select: { id: true },
        });
        if (activeOrder) return { kind: "active-order" };

        const assignedStatus = await transaction.orderStatus.findUnique({
          where: { code: "assigned" },
          select: { id: true },
        });
        if (!assignedStatus) {
          throw new Error('Order status "assigned" is not configured.');
        }

        const assignedAt = new Date();
        const attemptNumber =
          (await transaction.deliveryAssignment.count({ where: { orderId } })) + 1;

        await transaction.order.update({
          where: { id: orderId },
          data: {
            courierId: access.courier.id,
            statusId: assignedStatus.id,
            assignedAt,
          },
        });
        await transaction.deliveryAssignment.create({
          data: {
            orderId,
            courierId: access.courier.id,
            attemptNumber,
            assignedAt,
          },
        });
        await transaction.orderStatusHistory.create({
          data: {
            orderId,
            statusId: assignedStatus.id,
            note: "تم قبول الطلب وإسناده إلى المندوب.",
          },
        });
        await transaction.orderEvent.create({
          data: {
            orderId,
            type: "ASSIGNED",
            actor: "COURIER",
            actorId: access.courier.id,
            note: "تم قبول الطلب من المندوب.",
          },
        });

        return {
          kind: "accepted",
          orderNumber: order.orderNumber,
          assignedAt: assignedAt.toISOString(),
        };
      });
    } catch (error) {
      if (isActiveOrderUniqueConflict(error)) {
        return NextResponse.json(
          { error: "لديك طلب نشط بالفعل." },
          { status: 409 },
        );
      }
      throw error;
    }

    if (result.kind === "not-found") {
      return NextResponse.json({ error: "الطلب غير موجود." }, { status: 404 });
    }
    if (result.kind === "order-taken") {
      return NextResponse.json(
        { error: "الطلب اتسند لمندوب تاني" },
        { status: 409 },
      );
    }
    if (result.kind === "order-unavailable") {
      return NextResponse.json(
        { error: "الطلب لم يعد متاحًا." },
        { status: 409 },
      );
    }
    if (result.kind === "not-available") {
      return NextResponse.json(
        { error: "فعّل التوفر لاستلام الطلبات." },
        { status: 409 },
      );
    }
    if (result.kind === "active-order") {
      return NextResponse.json(
        { error: "لديك طلب نشط بالفعل." },
        { status: 409 },
      );
    }

    return NextResponse.json({
      orderNumber: result.orderNumber,
      assignedAt: result.assignedAt,
      statusCode: "assigned",
    });
  } catch (error) {
    console.error("Failed to accept courier order:", error);
    return NextResponse.json({ error: "تعذر قبول الطلب." }, { status: 500 });
  }
}
