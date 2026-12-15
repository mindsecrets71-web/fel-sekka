import { NextResponse } from "next/server";
import { getActiveCustomerAccess } from "@/lib/customer-session";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { isWebPushConfigured } from "@/lib/order-notifications";
import {
  removePushSubscription,
  savePushSubscription,
  SubscriptionOwnershipConflictError,
} from "@/lib/push-subscription-workflow";
import { prisma } from "@/lib/db";

async function readJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const access = await getActiveCustomerAccess();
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
      return NextResponse.json({ error: "بيانات الاشتراك ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const result = await savePushSubscription(access.customer.id, input, {
      saveSubscriptionAndEnable: async (customerId, subscription) => {
        await prisma.$transaction(async (transaction) => {
          const existing = await transaction.pushSubscription.findUnique({
            where: { endpoint: subscription.endpoint },
            select: { id: true, customerId: true, courierId: true },
          });
          if (
            existing &&
            (existing.customerId !== customerId || existing.courierId !== null)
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
                customerId,
                endpoint: subscription.endpoint,
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth,
                expirationTime,
              },
            });
          }

          const customerUpdate = await transaction.customer.updateMany({
            where: { id: customerId, isActive: true },
            data: {
              notificationsEnabled: true,
              notificationsConsentAt: new Date(),
              notificationsPreferenceUpdatedAt: new Date(),
              lastNotificationPermissionStatus: "GRANTED",
              notificationPermissionCheckedAt: new Date(),
            },
          });
          if (customerUpdate.count !== 1) {
            throw new Error("Active customer disappeared while saving push subscription.");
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
    console.error("Failed to save customer push subscription:", error);
    return NextResponse.json({ error: "تعذر تفعيل الإشعارات." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const access = await getActiveCustomerAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const input = await readJson(request);
    if (input === null) {
      return NextResponse.json({ error: "بيانات الاشتراك ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const result = await removePushSubscription(access.customer.id, input, {
      deactivateSubscription: async (customerId, endpoint) => {
        await prisma.pushSubscription.updateMany({
          where: { customerId, endpoint, isActive: true },
          data: { isActive: false },
        });
      },
      countActiveSubscriptions: (customerId) =>
        prisma.pushSubscription.count({
          where: { customerId, isActive: true },
        }),
      disableNotifications: async (customerId) => {
        await prisma.customer.updateMany({
          where: { id: customerId, isActive: true },
          data: {
            notificationsEnabled: false,
            notificationsPreferenceUpdatedAt: new Date(),
          },
        });
      },
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error("Failed to remove customer push subscription:", error);
    return NextResponse.json({ error: "تعذر إيقاف الإشعارات." }, { status: 500 });
  }
}
