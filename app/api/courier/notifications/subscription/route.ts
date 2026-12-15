import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { prisma } from "@/lib/db";
import { isWebPushConfigured } from "@/lib/order-notifications";
import {
  savePushSubscription,
  SubscriptionOwnershipConflictError,
} from "@/lib/push-subscription-workflow";

async function readJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }
    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { error: "خدمة الإشعارات غير مهيأة بعد." },
        { status: 503 },
      );
    }

    const input = await readJson(request);
    if (input === null) {
      return NextResponse.json(
        { error: "بيانات الاشتراك ليست بصيغة JSON صحيحة." },
        { status: 400 },
      );
    }

    const result = await savePushSubscription(access.courier.id, input, {
      saveSubscriptionAndEnable: async (courierId, subscription) => {
        await prisma.$transaction(async (transaction) => {
          const existing = await transaction.pushSubscription.findUnique({
            where: { endpoint: subscription.endpoint },
            select: { id: true, customerId: true, courierId: true },
          });
          if (
            existing &&
            (existing.customerId !== null || existing.courierId !== courierId)
          ) {
            throw new SubscriptionOwnershipConflictError();
          }

          const expirationTime =
            subscription.expirationTime == null
              ? null
              : new Date(subscription.expirationTime);
          if (existing) {
            await transaction.pushSubscription.update({
              where: { id: existing.id },
              data: {
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth,
                expirationTime,
                isActive: true,
              },
            });
          } else {
            await transaction.pushSubscription.create({
              data: {
                courierId,
                endpoint: subscription.endpoint,
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth,
                expirationTime,
              },
            });
          }
        });
      },
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    if (error instanceof SubscriptionOwnershipConflictError) {
      return NextResponse.json(
        { error: "هذا الاشتراك مرتبط بحساب آخر." },
        { status: 409 },
      );
    }
    console.error("Failed to save courier push subscription:", error);
    return NextResponse.json({ error: "تعذر تفعيل الإشعارات." }, { status: 500 });
  }
}
