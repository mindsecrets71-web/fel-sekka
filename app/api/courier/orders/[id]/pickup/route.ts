import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ id: string }> };

type PickupResult =
  | { kind: "picked-up"; status: { code: string; nameAr: string } }
  | { kind: "not-found" }
  | { kind: "not-merchant-order" }
  | { kind: "not-owned" }
  | { kind: "invalid-state" };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { id: orderId } = await params;
    if (!z.string().uuid().safeParse(orderId).success) {
      return NextResponse.json({ error: "رقم الطلب غير صالح." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (transaction): Promise<PickupResult> => {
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
          merchantId: true,
          courierId: true,
          status: { select: { code: true, nameAr: true } },
        },
      });
      if (!order) return { kind: "not-found" };
      if (!order.merchantId) return { kind: "not-merchant-order" };
      if (order.courierId !== access.courier.id) return { kind: "not-owned" };
      if (order.status.code === "picked_up") {
        return { kind: "picked-up", status: order.status };
      }
      if (order.status.code !== "assigned") return { kind: "invalid-state" };

      const pickedUpStatus = await transaction.orderStatus.findUnique({
        where: { code: "picked_up" },
        select: { id: true, code: true, nameAr: true },
      });
      if (!pickedUpStatus) {
        throw new Error('Order status "picked_up" is not configured.');
      }

      await transaction.order.update({
        where: { id: orderId },
        data: { statusId: pickedUpStatus.id },
      });
      await transaction.orderStatusHistory.create({
        data: {
          orderId,
          statusId: pickedUpStatus.id,
          note: "استلم المندوب الطلب من المحل.",
        },
      });
      await transaction.orderEvent.create({
        data: {
          orderId,
          type: "PICKED_UP",
          actor: "COURIER",
          actorId: access.courier.id,
          note: "استلم المندوب الطلب من المحل.",
        },
      });

      return {
        kind: "picked-up",
        status: { code: pickedUpStatus.code, nameAr: pickedUpStatus.nameAr },
      };
    });

    if (result.kind === "not-found") {
      return NextResponse.json({ error: "الطلب غير موجود." }, { status: 404 });
    }
    if (result.kind === "not-merchant-order") {
      return NextResponse.json({ error: "هذا المسار مخصص لطلبات المحلات." }, { status: 400 });
    }
    if (result.kind === "not-owned") {
      return NextResponse.json({ error: "الطلب غير مسند إليك." }, { status: 403 });
    }
    if (result.kind === "invalid-state") {
      return NextResponse.json(
        { error: "لا يمكن تأكيد استلام الطلب في حالته الحالية." },
        { status: 409 },
      );
    }

    return NextResponse.json({ status: result.status });
  } catch (error) {
    console.error("Failed to confirm merchant order pickup:", error);
    return NextResponse.json({ error: "تعذر تأكيد استلام الطلب." }, { status: 500 });
  }
}
