import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { getApprovedAreaFare } from "@/lib/approved-area-fares";
import { getAreaPairFare } from "@/lib/area-reference-fares";
import { createOrderSchema, isValidCustomerPhone } from "@/lib/order-validation";
import {
  recordOrderNotification,
  sendNewCourierOrderPush,
} from "@/lib/order-notifications";
import {
  ACTIVE_CUSTOMER_ORDER_STATUS_CODES,
} from "@/lib/order-workflow";
import { isPromoActive } from "@/lib/promo";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function isSerializableConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

function isSameOrder(
  order: {
    details: string | null;
    pickupGovernorateName: string;
    pickupAreaId: number | null;
    pickupAreaName: string | null;
    pickupAddress: string | null;
    pickupLat: unknown;
    pickupLng: unknown;
    dropoffGovernorateName: string;
    dropoffAreaId: number | null;
    dropoffAreaName: string | null;
    dropoffAddress: string | null;
    dropoffLat: unknown;
    dropoffLng: unknown;
  },
  input: {
    orderDetails: string | null;
    governorateName: string;
    pickupAreaId: number | null;
    pickupArea: string | null;
    pickupDetails: string | null;
    pickupLat: number | null;
    pickupLng: number | null;
    dropoffAreaId: number | null;
    dropoffArea: string | null;
    dropoffDetails: string | null;
    dropoffLat: number | null;
    dropoffLng: number | null;
  },
) {
  const asNumber = (value: unknown) => (value === null ? null : Number(value));

  return (
    order.details === input.orderDetails &&
    order.pickupGovernorateName === input.governorateName &&
    (order.pickupAreaId === input.pickupAreaId ||
      (order.pickupAreaId === null && order.pickupAreaName === input.pickupArea)) &&
    order.pickupAreaName === input.pickupArea &&
    order.pickupAddress === input.pickupDetails &&
    asNumber(order.pickupLat) === input.pickupLat &&
    asNumber(order.pickupLng) === input.pickupLng &&
    order.dropoffGovernorateName === input.governorateName &&
    (order.dropoffAreaId === input.dropoffAreaId ||
      (order.dropoffAreaId === null && order.dropoffAreaName === input.dropoffArea)) &&
    order.dropoffAreaName === input.dropoffArea &&
    order.dropoffAddress === input.dropoffDetails &&
    asNumber(order.dropoffLat) === input.dropoffLat &&
    asNumber(order.dropoffLng) === input.dropoffLng
  );
}

function createOrderNumber() {
  return `ORD-${new Date().getFullYear()}-${randomBytes(8).toString("hex").toUpperCase()}`;
}

function activeOrderWhere(customerId: string): Prisma.OrderWhereInput {
  return {
    customerId,
    status: {
      is: {
        code: { in: [...ACTIVE_CUSTOMER_ORDER_STATUS_CODES] },
      },
    },
  };
}

export async function GET() {
  await connection();

  let email: string | null | undefined;

  try {
    const session = await auth();
    email = session?.user?.email;
  } catch (error) {
    console.error("Failed to authenticate order-history request:", error);
    return NextResponse.json({ error: "تعذر التحقق من تسجيل الدخول." }, { status: 500 });
  }

  if (!email) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول لمتابعة الطلبات." }, { status: 401 });
  }

  try {
    const customer = await prisma.customer.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });
    if (!customer || !customer.isActive) {
      return NextResponse.json({ error: "حساب العميل غير متاح." }, { status: 403 });
    }

    const orders = await prisma.order.findMany({
      where: { customerId: customer.id },
      select: {
        id: true,
        orderNumber: true,
        createdAt: true,
        details: true,
        pickupGovernorateName: true,
        pickupAreaName: true,
        pickupAddress: true,
        pickupSource: true,
        dropoffGovernorateName: true,
        dropoffAreaName: true,
        dropoffAddress: true,
        dropoffSource: true,
        status: { select: { code: true, nameAr: true, isFinal: true } },
        history: {
          select: {
            createdAt: true,
            note: true,
            status: { select: { code: true, nameAr: true } },
          },
          orderBy: { createdAt: "asc" },
        },
        deliveryReports: {
          select: {
            result: true,
            reasonCode: true,
            notes: true,
            createdAt: true,
            courier: { select: { fullName: true, phone: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        rating: { select: { stars: true, comment: true, createdAt: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(
      {
        orders: orders.map((order) => ({
          ...order,
          createdAt: order.createdAt.toISOString(),
          history: order.history.map((entry) => ({
            ...entry,
            createdAt: entry.createdAt.toISOString(),
          })),
          deliveryReport: order.deliveryReports[0]
            ? ["awaiting_customer", "not_delivered", "failed"].includes(order.status.code)
              ? {
                ...order.deliveryReports[0],
                createdAt: order.deliveryReports[0].createdAt.toISOString(),
              }
              : null
            : null,
          rating: order.rating
            ? { ...order.rating, createdAt: order.rating.createdAt.toISOString() }
            : null,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load customer orders:", error);
    return NextResponse.json({ error: "تعذر تحميل طلباتك." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let email: string | null | undefined;

  try {
    const session = await auth();
    email = session?.user?.email;
  } catch (error) {
    console.error("Failed to authenticate order request:", error);
    return NextResponse.json({ error: "تعذر التحقق من تسجيل الدخول." }, { status: 500 });
  }

  if (!email) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول لإنشاء طلب." }, { status: 401 });
  }

  let customer: { id: string; isActive: boolean; phone: string | null } | null;
  try {
    customer = await prisma.customer.findUnique({
      where: { email },
      select: { id: true, isActive: true, phone: true },
    });
  } catch (error) {
    console.error("Failed to load order customer:", error);
    return NextResponse.json({ error: "تعذر التحقق من حساب العميل." }, { status: 500 });
  }
  if (!customer || !customer.isActive) {
    return NextResponse.json({ error: "حساب العميل غير متاح." }, { status: 403 });
  }
  if (!isValidCustomerPhone(customer.phone)) {
    return NextResponse.json(
      {
        error: "أكمل بيانات حسابك وأضف رقم هاتف مصريًا صحيحًا قبل إنشاء الطلب.",
        code: "PROFILE_INCOMPLETE",
      },
      { status: 409 },
    );
  }

  const idempotencyKey = request.headers.get("Idempotency-Key");
  if (!idempotencyKey || !z.string().uuid().safeParse(idempotencyKey).success) {
    return NextResponse.json({ error: "مفتاح الطلب غير صالح." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "بيانات الطلب ليست بصيغة JSON صحيحة." }, { status: 400 });
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "تحقق من بيانات الاستلام والتسليم ثم حاول مرة أخرى." },
      { status: 400 },
    );
  }

  try {
    const operatingGovernorate = await prisma.governorate.findUnique({
      where: { nameAr: "السويس" },
      select: { id: true, nameAr: true, isActive: true },
    });
    if (!operatingGovernorate?.isActive) {
      return NextResponse.json(
        { error: "محافظة السويس غير متاحة حاليًا." },
        { status: 409 },
      );
    }

    const [pickupArea, dropoffArea] = await Promise.all([
      parsed.data.pickupAreaId
        ? prisma.area.findFirst({
            where: {
              id: parsed.data.pickupAreaId,
              isActive: true,
              governorateId: operatingGovernorate.id,
            },
            select: { id: true, nameAr: true },
          })
        : Promise.resolve(null),
      parsed.data.dropoffAreaId
        ? prisma.area.findFirst({
            where: {
              id: parsed.data.dropoffAreaId,
              isActive: true,
              governorateId: operatingGovernorate.id,
            },
            select: { id: true, nameAr: true },
          })
        : Promise.resolve(null),
    ]);

    if (
      (parsed.data.pickupAreaId !== null && !pickupArea) ||
      (parsed.data.dropoffAreaId !== null && !dropoffArea)
    ) {
      return NextResponse.json(
        { error: "إحدى المناطق المحددة لا تتبع محافظة السويس أو لم تعد متاحة." },
        { status: 400 },
      );
    }

    const orderInput = {
      orderDetails: parsed.data.orderDetails || null,
      governorateName: operatingGovernorate.nameAr,
      pickupAreaId: pickupArea?.id ?? null,
      pickupArea: pickupArea?.nameAr ?? null,
      pickupDetails: parsed.data.pickupDetails || null,
      pickupLat:
        parsed.data.pickupLatitude !== undefined
          ? parsed.data.pickupLatitude
          : parsed.data.pickupLat ?? null,
      pickupLng:
        parsed.data.pickupLongitude !== undefined
          ? parsed.data.pickupLongitude
          : parsed.data.pickupLng ?? null,
      dropoffAreaId: dropoffArea?.id ?? null,
      dropoffArea: dropoffArea?.nameAr ?? null,
      dropoffDetails: parsed.data.dropoffDetails || null,
      dropoffLat: parsed.data.dropoffLat,
      dropoffLng: parsed.data.dropoffLng,
    };

    const existing = await prisma.order.findFirst({
      where: { customerId: customer.id, idempotencyKey },
      include: { status: { select: { code: true } } },
    });
    if (existing) {
      if (!isSameOrder(existing, orderInput)) {
        return NextResponse.json(
          { error: "استخدمت هذا المفتاح لبيانات مختلفة. أعد إرسال الطلب بمفتاح جديد." },
          { status: 409 },
        );
      }
      return NextResponse.json(
        { orderNumber: existing.orderNumber, statusCode: existing.status.code },
        { status: 200 },
      );
    }

    const activeOrder = await prisma.order.findFirst({
      where: activeOrderWhere(customer.id),
      select: { id: true },
    });
    if (activeOrder) {
      return NextResponse.json(
        {
          error:
            "لديك طلب قيد التنفيذ. لا يمكنك إنشاء طلب جديد حتى يتم إغلاق الطلب الحالي.",
          code: "ACTIVE_ORDER_EXISTS",
        },
        { status: 409 },
      );
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const creation = await prisma.$transaction(
          async (transaction) => {
            const transactionActiveOrder = await transaction.order.findFirst({
              where: activeOrderWhere(customer.id),
              select: { id: true },
            });
            if (transactionActiveOrder) {
              return { kind: "active-order-exists" as const };
            }

            const transactionGovernorate = await transaction.governorate.findUnique({
              where: { id: operatingGovernorate.id },
              select: { isActive: true },
            });
            if (!transactionGovernorate?.isActive) {
              return { kind: "governorate-unavailable" as const };
            }

            const transactionAreas = await transaction.area.findMany({
              where: {
                id: {
                  in: [orderInput.pickupAreaId, orderInput.dropoffAreaId].filter(
                    (areaId): areaId is number => areaId !== null,
                  ),
                },
                isActive: true,
                governorateId: operatingGovernorate.id,
              },
              select: { id: true, areaReferencePriceEgp: true },
            });
            const selectedAreaCount = new Set([
              orderInput.pickupAreaId,
              orderInput.dropoffAreaId,
            ].filter((areaId): areaId is number => areaId !== null)).size;
            if (transactionAreas.length !== selectedAreaCount) {
              return { kind: "area-unavailable" as const };
            }

            const transactionAreasById = new Map(
              transactionAreas.map((area) => [area.id, area]),
            );
            let fare: number | null = null;
            if (orderInput.pickupAreaId !== null && orderInput.dropoffAreaId !== null) {
              const approvedPairPrice = await getApprovedAreaFare(
                transaction,
                orderInput.pickupAreaId,
                orderInput.dropoffAreaId,
              );
              fare = getAreaPairFare(
                approvedPairPrice,
                transactionAreasById.get(orderInput.pickupAreaId)?.areaReferencePriceEgp ?? null,
                transactionAreasById.get(orderInput.dropoffAreaId)?.areaReferencePriceEgp ?? null,
              );
            } else {
              const availableAreaId =
                orderInput.pickupAreaId ?? orderInput.dropoffAreaId;
              const referenceFare = availableAreaId === null
                ? null
                : transactionAreasById.get(availableAreaId)?.areaReferencePriceEgp ?? null;
              fare = referenceFare;
            }
            if (fare === null) {
              return { kind: "fare-unavailable" as const };
            }
            const farePriceEgp = fare.toFixed(2);
            const promoApplied = isPromoActive();
            const discountAmount = promoApplied
              ? Number((Number(farePriceEgp) * 0.5).toFixed(2))
              : 0;
            if (
              parsed.data.expectedFarePriceEgp &&
              parsed.data.expectedFarePriceEgp !== farePriceEgp
            ) {
              return { kind: "fare-changed" as const, farePriceEgp };
            }

            const waitingStatus = await transaction.orderStatus.findUnique({
              where: { code: "waiting_assignment" },
            });
            if (!waitingStatus) {
              throw new Error('Order status "waiting_assignment" is not configured.');
            }

            const createdOrder = await transaction.order.create({
              data: {
                orderNumber: createOrderNumber(),
                customerId: customer.id,
                statusId: waitingStatus.id,
                details: orderInput.orderDetails,
                pickupGovernorateName: orderInput.governorateName,
                pickupAreaId: orderInput.pickupAreaId,
                pickupAreaName: orderInput.pickupArea,
                pickupAddress: orderInput.pickupDetails,
                pickupLatitude: orderInput.pickupLat,
                pickupLongitude: orderInput.pickupLng,
                pickupLat: orderInput.pickupLat,
                pickupLng: orderInput.pickupLng,
                pickupSource: orderInput.pickupLat === null ? "manual" : "gps",
                dropoffGovernorateName: orderInput.governorateName,
                dropoffAreaId: orderInput.dropoffAreaId,
                dropoffAreaName: orderInput.dropoffArea,
                dropoffAddress: orderInput.dropoffDetails,
                dropoffLat: orderInput.dropoffLat,
                dropoffLng: orderInput.dropoffLng,
                dropoffSource: orderInput.dropoffLat === null ? "manual" : "gps",
                farePriceEgp: new Prisma.Decimal(farePriceEgp),
                discountAmount,
                promoApplied,
                idempotencyKey,
              },
            });

            await transaction.orderStatusHistory.create({
              data: {
                orderId: createdOrder.id,
                statusId: waitingStatus.id,
                note: "تم استلام الطلب، في انتظار إسناد مندوب.",
              },
            });
            await transaction.orderEvent.create({
              data: {
                orderId: createdOrder.id,
                type: "WAITING_ASSIGNMENT",
                actor: "SYSTEM",
                note: "تم استلام الطلب، في انتظار إسناد مندوب.",
              },
            });

            return {
              kind: "created" as const,
              createdOrder,
              farePriceEgp,
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );

        if (creation.kind === "active-order-exists") {
          return NextResponse.json(
            {
              error:
                "لديك طلب قيد التنفيذ. لا يمكنك إنشاء طلب جديد حتى يتم إغلاق الطلب الحالي.",
              code: "ACTIVE_ORDER_EXISTS",
            },
            { status: 409 },
          );
        }
        if (creation.kind === "governorate-unavailable") {
          return NextResponse.json(
            { error: "محافظة السويس غير متاحة حاليًا." },
            { status: 409 },
          );
        }
        if (creation.kind === "area-unavailable") {
          return NextResponse.json(
            { error: "إحدى المنطقتين لم تعد نشطة. حدّث قائمة المناطق." },
            { status: 409 },
          );
        }
        if (creation.kind === "fare-unavailable") {
          return NextResponse.json(
            { error: "السعر غير متاح", code: "FARE_UNAVAILABLE" },
            { status: 409 },
          );
        }
        if (creation.kind === "fare-changed") {
          return NextResponse.json(
            {
              error: "تغير سعر المشوار. راجع السعر الجديد ثم حاول مجددًا.",
              code: "FARE_CHANGED",
              priceEgp: creation.farePriceEgp,
            },
            { status: 409 },
          );
        }

        const notification = await recordOrderNotification(
          creation.createdOrder.id,
          "received",
        );
        try {
          await sendNewCourierOrderPush(creation.createdOrder.id);
        } catch (error) {
          console.error("New order was saved but courier push dispatch failed.", {
            orderId: creation.createdOrder.id,
            error,
          });
        }

        console.info("New delivery order received:", creation.createdOrder.orderNumber);
        return NextResponse.json(
          {
            orderNumber: creation.createdOrder.orderNumber,
            statusCode: "waiting_assignment",
            notificationStatus: notification.status,
            notificationWarning: notification.warning,
          },
          { status: 201 },
        );
      } catch (error) {
        if (isSerializableConflict(error)) continue;
        if (!isUniqueConstraintError(error)) throw error;

        const duplicate = await prisma.order.findFirst({
          where: { customerId: customer.id, idempotencyKey },
          include: { status: { select: { code: true } } },
        });
        if (duplicate) {
          if (isSameOrder(duplicate, orderInput)) {
            return NextResponse.json(
              { orderNumber: duplicate.orderNumber, statusCode: duplicate.status.code },
              { status: 200 },
            );
          }
          return NextResponse.json(
            { error: "استخدمت هذا المفتاح لبيانات مختلفة. أعد إرسال الطلب بمفتاح جديد." },
            { status: 409 },
          );
        }
      }
    }

    console.error("Could not allocate a unique order number after several attempts.");
    return NextResponse.json({ error: "تعذر إنشاء رقم للطلب. حاول مرة أخرى." }, { status: 503 });
  } catch (error) {
    console.error("Failed to create delivery order:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء حفظ الطلب." }, { status: 500 });
  }
}