import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveCustomerAccess } from "@/lib/customer-session";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { isWebPushConfigured } from "@/lib/order-notifications";
import { prisma } from "@/lib/db";

const permissionStatusSchema = z.enum(["UNKNOWN", "PROMPT", "GRANTED", "DENIED", "UNSUPPORTED"]);
const preferenceUpdateSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("location-permission"),
      status: permissionStatusSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("notification-permission"),
      status: permissionStatusSchema,
    })
    .strict(),
  z.object({ type: z.literal("notifications-off") }).strict(),
]);

export async function GET() {
  try {
    const access = await getActiveCustomerAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const [customer, activeSubscriptionCount] = await Promise.all([
      prisma.customer.findUnique({
        where: { id: access.customer.id },
        select: {
          notificationsEnabled: true,
          notificationsConsentAt: true,
          notificationsPreferenceUpdatedAt: true,
          lastNotificationPermissionStatus: true,
          notificationPermissionCheckedAt: true,
          locationConsentAt: true,
          lastLocationPermissionStatus: true,
          locationPermissionCheckedAt: true,
        },
      }),
      prisma.pushSubscription.count({
        where: { customerId: access.customer.id, isActive: true },
      }),
    ]);

    if (!customer) {
      return NextResponse.json({ error: "حساب العميل غير متاح." }, { status: 403 });
    }

    return NextResponse.json(
      {
        ...customer,
        activeSubscriptionCount,
        pushConfigured: isWebPushConfigured(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load customer preferences:", error);
    return NextResponse.json({ error: "تعذر تحميل إعدادات الحساب." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await getActiveCustomerAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات الإعدادات ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = preferenceUpdateSchema.safeParse(input);
    if (!parsed.success) {
      return NextResponse.json({ error: "تحديث حالة الإذن غير صالح." }, { status: 400 });
    }

    const now = new Date();
    if (parsed.data.type === "location-permission") {
      await prisma.customer.updateMany({
        where: { id: access.customer.id, isActive: true },
        data: {
          locationConsentAt: now,
          lastLocationPermissionStatus: parsed.data.status,
          locationPermissionCheckedAt: now,
        },
      });
    } else if (parsed.data.type === "notification-permission") {
      await prisma.customer.updateMany({
        where: { id: access.customer.id, isActive: true },
        data: {
          lastNotificationPermissionStatus: parsed.data.status,
          notificationPermissionCheckedAt: now,
        },
      });
    } else {
      await prisma.$transaction([
        prisma.pushSubscription.updateMany({
          where: { customerId: access.customer.id, isActive: true },
          data: { isActive: false },
        }),
        prisma.customer.updateMany({
          where: { id: access.customer.id, isActive: true },
          data: {
            notificationsEnabled: false,
            notificationsPreferenceUpdatedAt: now,
          },
        }),
      ]);
    }

    return NextResponse.json({ updated: true });
  } catch (error) {
    console.error("Failed to update customer preferences:", error);
    return NextResponse.json({ error: "تعذر تحديث إعدادات الحساب." }, { status: 500 });
  }
}
