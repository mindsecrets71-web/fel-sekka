import { randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getApprovedAreaFare } from "@/lib/approved-area-fares";
import { getAreaPairFare } from "@/lib/area-reference-fares";
import { prisma } from "@/lib/db";
import { isValidCustomerPhone } from "@/lib/order-validation";
import {
  recordOrderNotification,
  sendNewCourierOrderPush,
} from "@/lib/order-notifications";
import { isPromoActive } from "@/lib/promo";

const merchantOrderSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/i),
    idempotencyKey: z.string().uuid(),
    customerName: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim().length === 0 ? null : value,
      z.string().trim().min(2).max(100).nullable().optional(),
    ),
    customerPhone: z.string().trim().regex(/^01[0125]\d{8}$/),
    dropoffAreaId: z.number().int().positive(),
    dropoffAddress: z.string().trim().max(300).optional().default(""),
    expectedFarePriceEgp: z.string().regex(/^\d{1,8}\.\d{2}$/),
  })
  .strict();

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function isSerializableConflict(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

function createOrderNumber() {
  return `ORD-${new Date().getFullYear()}-${randomBytes(8).toString("hex").toUpperCase()}`;
}

function matchesSubmission(
  order: {
    customerName: string | null;
    customerPhone: string | null;
    pickupAreaId: number | null;
    dropoffAreaId: number | null;
    dropoffAddress: string | null;
  },
  input: {
    customerName: string | null;
    customerPhone: string;
    pickupAreaId: number;
    dropoffAreaId: number;
    dropoffAddress: string | null;
  },
) {
  return (
    order.customerName === input.customerName &&
    order.customerPhone === input.customerPhone &&
    order.pickupAreaId === input.pickupAreaId &&
    order.dropoffAreaId === input.dropoffAreaId &&
    order.dropoffAddress === input.dropoffAddress
  );
}

export async function POST(request: Request) {
  await connection();
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "بيانات الطلب ليست بصيغة JSON صحيحة." }, { status: 400 });
  }

  const parsed = merchantOrderSchema.safeParse(body);
  if (!parsed.success || !isValidCustomerPhone(parsed.data?.customerPhone)) {
    return NextResponse.json(
      { error: parsed.success ? "رقم هاتف العميل غير صالح." : "تحقق من بيانات الطلب." },
      { status: 400 },
    );
  }

  const input = {
    customerName: parsed.data.customerName?.trim() || null,
    customerPhone: parsed.data.customerPhone,
    dropoffAreaId: parsed.data.dropoffAreaId,
    dropoffAddress: parsed.data.dropoffAddress || null,
  };

  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const result = await prisma.$transaction(
          async (transaction) => {
            const merchant = await transaction.merchant.findUnique({
              where: { token: parsed.data.token },
              select: {
                id: true,
                name: true,
                isActive: true,
                latitude: true,
                longitude: true,
                pickupLatitude: true,
                pickupLongitude: true,
                pickupArea: {
                  select: {
                    id: true,
                    nameAr: true,
                    isActive: true,
                    areaReferencePriceEgp: true,
                    governorateId: true,
                    governorate: { select: { nameAr: true, isActive: true } },
                  },
                },
              },
            });

            if (!merchant?.isActive) return { kind: "invalid-merchant" as const };
            if (
              merchant.pickupLatitude === null ||
              merchant.pickupLongitude === null
            ) {
              return { kind: "location-required" as const };
            }
            const pickupArea = merchant.pickupArea;
            if (!pickupArea.isActive || !pickupArea.governorate.isActive) {
              return { kind: "pickup-unavailable" as const };
            }

            const idempotentOrder = await transaction.order.findFirst({
              where: {
                merchantId: merchant.id,
                idempotencyKey: parsed.data.idempotencyKey,
              },
              select: {
                orderNumber: true,
                customerName: true,
                customerPhone: true,
                pickupAreaId: true,
                dropoffAreaId: true,
                dropoffAddress: true,
                status: { select: { code: true } },
              },
            });
            if (idempotentOrder) {
              return matchesSubmission(idempotentOrder, {
                ...input,
                pickupAreaId: pickupArea.id,
              })
                ? {
                    kind: "duplicate" as const,
                    orderNumber: idempotentOrder.orderNumber,
                    statusCode: idempotentOrder.status.code,
                  }
                : { kind: "idempotency-conflict" as const };
            }

            const dropoffArea = await transaction.area.findFirst({
              where: {
                id: input.dropoffAreaId,
                isActive: true,
                governorateId: pickupArea.governorateId,
                governorate: { isActive: true },
              },
              select: { id: true, nameAr: true, areaReferencePriceEgp: true },
            });
            if (!dropoffArea) return { kind: "dropoff-unavailable" as const };

            const approvedPairPrice = await getApprovedAreaFare(
              transaction,
              pickupArea.id,
              dropoffArea.id,
            );
            const fare = getAreaPairFare(
              approvedPairPrice,
              pickupArea.areaReferencePriceEgp,
              dropoffArea.areaReferencePriceEgp,
            );
            if (fare === null) return { kind: "fare-unavailable" as const };

            const farePriceEgp = fare.toFixed(2);
            const promoApplied = isPromoActive();
            const discountAmount = promoApplied
              ? Number((Number(farePriceEgp) * 0.5).toFixed(2))
              : 0;
            if (farePriceEgp !== parsed.data.expectedFarePriceEgp) {
              return { kind: "fare-changed" as const, farePriceEgp };
            }

            const waitingStatus = await transaction.orderStatus.findUnique({
              where: { code: "waiting_assignment" },
              select: { id: true },
            });
            if (!waitingStatus) {
              throw new Error('Order status "waiting_assignment" is not configured.');
            }

            const customer = await transaction.customer.create({
              data: {
                email: `merchant-order-${randomUUID()}@fel-sekka.invalid`,
                fullName: input.customerName ?? "عميل المحل",
                phone: input.customerPhone,
              },
              select: { id: true },
            });

            const createdOrder = await transaction.order.create({
              data: {
                orderNumber: createOrderNumber(),
                customerId: customer.id,
                merchantId: merchant.id,
                customerName: input.customerName,
                customerPhone: input.customerPhone,
                statusId: waitingStatus.id,
                pickupGovernorateName: pickupArea.governorate.nameAr,
                pickupAreaId: pickupArea.id,
                pickupAreaName: pickupArea.nameAr,
                pickupAddress: null,
                pickupLatitude:
                  merchant.pickupLatitude,
                pickupLongitude:
                  merchant.pickupLongitude,
                pickupLat: merchant.pickupLatitude,
                pickupLng: merchant.pickupLongitude,
                pickupSource: "gps",
                dropoffGovernorateName: pickupArea.governorate.nameAr,
                dropoffAreaId: dropoffArea.id,
                dropoffAreaName: dropoffArea.nameAr,
                dropoffAddress: input.dropoffAddress,
                details: input.dropoffAddress,
                dropoffSource: "manual",
                farePriceEgp: new Prisma.Decimal(farePriceEgp),
                discountAmount,
                promoApplied,
                idempotencyKey: parsed.data.idempotencyKey,
              },
              select: { id: true, orderNumber: true },
            });

            await transaction.orderStatusHistory.create({
              data: {
                orderId: createdOrder.id,
                statusId: waitingStatus.id,
                note: `تم استلام الطلب من محل ${merchant.name}، في انتظار إسناد مندوب.`,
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
              id: createdOrder.id,
              orderNumber: createdOrder.orderNumber,
              farePriceEgp,
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );

        if (result.kind === "invalid-merchant") {
          return NextResponse.json({ error: "رابط غير صالح." }, { status: 404 });
        }
        if (result.kind === "location-required") {
          return NextResponse.json(
            { error: "يجب تحديد موقع المحل أولاً." },
            { status: 400 },
          );
        }
        if (result.kind === "pickup-unavailable") {
          return NextResponse.json(
            { error: "منطقة استلام المحل غير متاحة حاليًا." },
            { status: 409 },
          );
        }
        if (result.kind === "dropoff-unavailable") {
          return NextResponse.json(
            { error: "منطقة التسليم غير موجودة أو غير متاحة." },
            { status: 400 },
          );
        }
        if (result.kind === "idempotency-conflict") {
          return NextResponse.json(
            { error: "مفتاح الإرسال مستخدم لبيانات طلب مختلفة." },
            { status: 409 },
          );
        }
        if (result.kind === "fare-unavailable") {
          return NextResponse.json(
            { error: "السعر غير متاح لهذا المشوار.", code: "FARE_UNAVAILABLE" },
            { status: 409 },
          );
        }
        if (result.kind === "fare-changed") {
          return NextResponse.json(
            {
              error: "تغير سعر المشوار، تم تحديث السعر. راجعه ثم أرسل الطلب مجددًا.",
              code: "FARE_CHANGED",
              priceEgp: result.farePriceEgp,
            },
            { status: 409 },
          );
        }
        if (result.kind === "duplicate") {
          return NextResponse.json(
            { orderNumber: result.orderNumber, statusCode: result.statusCode },
            { status: 200 },
          );
        }

        const notification = await recordOrderNotification(result.id, "received");
        try {
          await sendNewCourierOrderPush(result.id);
        } catch (error) {
          console.error("Merchant order was saved but courier push dispatch failed.", {
            orderId: result.id,
            error,
          });
        }
        return NextResponse.json(
          {
            orderNumber: result.orderNumber,
            statusCode: "waiting_assignment",
            notificationStatus: notification.status,
            notificationWarning: notification.warning,
          },
          { status: 201 },
        );
      } catch (error) {
        if (isSerializableConflict(error)) continue;
        if (isUniqueConstraintError(error)) {
          const merchant = await prisma.merchant.findUnique({
            where: { token: parsed.data.token },
            select: { id: true, pickupAreaId: true },
          });
          if (merchant) {
            const duplicate = await prisma.order.findFirst({
              where: {
                merchantId: merchant.id,
                idempotencyKey: parsed.data.idempotencyKey,
              },
              select: {
                orderNumber: true,
                customerName: true,
                customerPhone: true,
                pickupAreaId: true,
                dropoffAreaId: true,
                dropoffAddress: true,
                status: { select: { code: true } },
              },
            });
            if (
              duplicate &&
              matchesSubmission(duplicate, { ...input, pickupAreaId: merchant.pickupAreaId })
            ) {
              return NextResponse.json(
                { orderNumber: duplicate.orderNumber, statusCode: duplicate.status.code },
                { status: 200 },
              );
            }
            if (duplicate) {
              return NextResponse.json(
                { error: "مفتاح الإرسال مستخدم لبيانات طلب مختلفة." },
                { status: 409 },
              );
            }
          }
        }
        throw error;
      }
    }

    return NextResponse.json({ error: "تعذر حفظ الطلب. حاول مرة أخرى." }, { status: 503 });
  } catch (error) {
    console.error("Failed to create merchant order:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء حفظ الطلب." }, { status: 500 });
  }
}
