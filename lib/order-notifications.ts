import { Prisma } from "@prisma/client";
import * as webPush from "web-push";
import { prisma } from "@/lib/db";
import { deliverOrderPushOnce } from "@/lib/push-notification-delivery";
import { getOrderNotificationMessage } from "@/lib/order-notification-messages";

function getVapidConfiguration() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();
  const enabled = process.env.WEB_PUSH_ENABLED?.trim().toLowerCase() === "true";
  if (!enabled || !publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}

export function isWebPushConfigured() {
  return getVapidConfiguration() !== null;
}

export async function sendNewCourierOrderPush(orderId: string) {
  const vapid = getVapidConfiguration();
  if (!vapid) return;

  const recentCutoff = new Date(Date.now() - 15 * 60 * 1000);
  const couriers = await prisma.courier.findMany({
    where: {
      isActive: true,
      isAvailable: true,
      lastSeenAt: { gte: recentCutoff },
    },
    select: {
      id: true,
      pushSubscriptions: {
        where: { isActive: true },
        select: {
          id: true,
          endpoint: true,
          p256dh: true,
          auth: true,
          expirationTime: true,
        },
      },
    },
  });

  const subscriptions = couriers.flatMap((courier) =>
    courier.pushSubscriptions.map((subscription) => ({
      courierId: courier.id,
      subscription,
    })),
  );
  if (subscriptions.length === 0) return;

  webPush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  const payload = JSON.stringify({
    title: "طلب جديد",
    body: "يوجد طلب جديد متاح للقبول",
    orderId,
  });

  await Promise.all(
    subscriptions.map(async ({ courierId, subscription }) => {
      try {
        await webPush.sendNotification(
          {
            endpoint: subscription.endpoint,
            expirationTime: subscription.expirationTime?.getTime() ?? null,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          payload,
          { TTL: 3600 },
        );
      } catch (error) {
        const statusCode = getPushStatusCode(error);
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.updateMany({
            where: {
              id: subscription.id,
              courierId,
              isActive: true,
            },
            data: { isActive: false },
          });
        }
        console.error("Failed to send courier order push:", {
          courierId,
          subscriptionId: subscription.id,
          statusCode,
          error,
        });
      }
    }),
  );
}

export async function enqueueOrderNotification(
  transaction: Prisma.TransactionClient,
  orderId: string,
  statusCode: string,
) {
  if (!getOrderNotificationMessage(statusCode)) return null;

  const event = await transaction.orderNotificationEvent.create({
    data: { orderId, statusCode },
    select: { id: true },
  });
  return event.id;
}

function isMissingNotificationTable(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2021" &&
    typeof error.meta?.modelName === "string" &&
    ["OrderNotificationEvent", "PushNotificationDelivery", "PushSubscription"].includes(
      error.meta.modelName,
    )
  );
}

function getNotificationWarning(status: string) {
  if (status === "not-configured") {
    return "خدمة الإشعارات الفورية غير مهيأة؛ ستظل الحالة متاحة في صفحة المتابعة.";
  }
  if (status === "disabled") {
    return "لم يُرسل إشعار فوري لأن العميل لم يفعّل إشعارات الطلب.";
  }
  if (status === "no-subscriptions") {
    return "لم يُرسل إشعار فوري لعدم وجود اشتراك نشط لدى العميل.";
  }
  if (status === "failed" || status === "not-found") {
    return "تعذر إرسال الإشعار الفوري. راجع سجل الخادم؛ تم حفظ تحديث الطلب.";
  }
  return null;
}

export async function recordOrderNotification(orderId: string, statusCode: string) {
  if (!getOrderNotificationMessage(statusCode)) {
    return { status: null, warning: null };
  }

  let eventId: string | null;
  try {
    eventId = await prisma.$transaction((transaction) =>
      enqueueOrderNotification(transaction, orderId, statusCode),
    );
  } catch (error) {
    const schemaUnavailable = isMissingNotificationTable(error);
    console.error("Order was saved but its notification event could not be recorded.", {
      orderId,
      statusCode,
      error,
    });
    return {
      status: schemaUnavailable ? "schema-unavailable" : "enqueue-failed",
      warning: schemaUnavailable
        ? "تعذر تجهيز الإشعار لأن جداول الإشعارات غير مهيأة. تم حفظ الطلب أو الحالة وستظهر للعميل عند التحديث."
        : "تعذر تجهيز إشعار الطلب. تم حفظ الطلب أو الحالة؛ راجع سجل الخادم.",
    };
  }

  if (!eventId) return { status: null, warning: null };

  try {
    const status = await dispatchOrderNotification(eventId);
    if (status !== "sent" && status !== "already-processed") {
      console.info("Order was saved without a completed push delivery.", {
        orderId,
        notificationEventId: eventId,
        notificationStatus: status,
      });
    }
    return { status, warning: getNotificationWarning(status) };
  } catch (error) {
    console.error("Order was saved but its push notification could not be dispatched.", {
      orderId,
      notificationEventId: eventId,
      error,
    });
    return {
      status: "dispatch-failed",
      warning: "تعذر إرسال الإشعار الفوري. راجع سجل الخادم؛ تم حفظ تحديث الطلب.",
    };
  }
}

function getPushStatusCode(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof error.statusCode === "number"
  ) {
    return error.statusCode;
  }
  return null;
}

export async function dispatchOrderNotification(eventId: string) {
  const vapid = getVapidConfiguration();
  if (!vapid) return "not-configured" as const;

  const event = await prisma.orderNotificationEvent.findUnique({
    where: { id: eventId },
    include: {
      order: {
        select: {
          customer: {
            select: {
              id: true,
              notificationsEnabled: true,
              pushSubscriptions: {
                where: { isActive: true },
                select: {
                  id: true,
                  endpoint: true,
                  p256dh: true,
                  auth: true,
                  expirationTime: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!event) return "not-found" as const;
  const message = getOrderNotificationMessage(event.statusCode);
  if (!message) return "unsupported-status" as const;
  if (!event.order.customer.notificationsEnabled) return "disabled" as const;

  const subscriptions = event.order.customer.pushSubscriptions;
  if (subscriptions.length === 0) return "no-subscriptions" as const;

  webPush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  await prisma.pushNotificationDelivery.createMany({
    data: subscriptions.map((subscription) => ({
      eventId: event.id,
      subscriptionId: subscription.id,
    })),
    skipDuplicates: true,
  });

  const payload = JSON.stringify({
    title: message.title,
    body: message.body,
    eventId: event.id,
    statusCode: event.statusCode,
    url: "/track-order",
  });
  let sentCount = 0;
  let failedCount = 0;

  for (const subscription of subscriptions) {
    const result = await deliverOrderPushOnce(
      event.id,
      subscription.id,
      {
        claimPendingDelivery: async (notificationEventId, subscriptionId) => {
          const claimed = await prisma.pushNotificationDelivery.updateMany({
            where: {
              eventId: notificationEventId,
              subscriptionId,
              status: "PENDING",
            },
            data: { status: "SENDING", attempts: { increment: 1 } },
          });
          return claimed.count === 1;
        },
        markDeliverySent: async (notificationEventId, subscriptionId) => {
          await prisma.pushNotificationDelivery.updateMany({
            where: {
              eventId: notificationEventId,
              subscriptionId,
              status: "SENDING",
            },
            data: { status: "SENT", sentAt: new Date(), lastError: null },
          });
        },
        markDeliveryFailed: async (notificationEventId, subscriptionId, errorCode) => {
          await prisma.pushNotificationDelivery.updateMany({
            where: {
              eventId: notificationEventId,
              subscriptionId,
              status: "SENDING",
            },
            data: { status: "FAILED", lastError: errorCode.slice(0, 500) },
          });
        },
      },
      async () => {
        await webPush.sendNotification(
          {
            endpoint: subscription.endpoint,
            expirationTime: subscription.expirationTime?.getTime() ?? null,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          payload,
          { TTL: 3600 },
        );
      },
      async (error) => {
        const statusCode = getPushStatusCode(error);
        if (statusCode !== 404 && statusCode !== 410) return;

        await prisma.pushSubscription.updateMany({
          where: { id: subscription.id, customerId: event.order.customer.id },
          data: { isActive: false },
        });
        const activeCount = await prisma.pushSubscription.count({
          where: { customerId: event.order.customer.id, isActive: true },
        });
        if (activeCount === 0) {
          await prisma.customer.updateMany({
            where: { id: event.order.customer.id },
            data: {
              notificationsEnabled: false,
              notificationsPreferenceUpdatedAt: new Date(),
            },
          });
        }
      },
    );

    if (result === "sent") sentCount += 1;
    if (result === "failed") failedCount += 1;
  }

  if (failedCount > 0) {
    console.error("One or more order push notifications failed.", {
      eventId,
      failedCount,
    });
    return "failed" as const;
  }
  return sentCount > 0 ? ("sent" as const) : ("already-processed" as const);
}
