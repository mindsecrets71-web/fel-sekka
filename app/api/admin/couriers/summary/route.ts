import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية عرض إحصائيات المندوبين." }, { status: 403 });
    }

    const now = new Date();
    const recentlySeenAt = new Date(now.getTime() - 15 * 60 * 1000);
    const [availableNow, unavailable, suspended, deliveredTodayRows] = await Promise.all([
      prisma.courier.count({
        where: {
          isActive: true,
          isAvailable: true,
          lastSeenAt: { gte: recentlySeenAt },
        },
      }),
      prisma.courier.count({
        where: { isActive: true, isAvailable: false },
      }),
      prisma.courier.count({
        where: { isActive: false },
      }),
      prisma.$queryRaw<Array<{ completedToday: number }>>`
        SELECT COUNT(*)::int AS "completedToday"
        FROM "DeliveryReport"
        WHERE "actor" = 'COURIER'
          AND "result" = 'DELIVERED'
          AND "createdAt" >= (
            (
              (NOW() AT TIME ZONE 'Africa/Cairo')::date::timestamp
              AT TIME ZONE 'Africa/Cairo'
            ) AT TIME ZONE 'UTC'
          )
      `,
    ]);

    return NextResponse.json(
      {
        availableNow,
        unavailable,
        suspended,
        completedToday: deliveredTodayRows[0]?.completedToday ?? 0,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load courier summary:", error);
    return NextResponse.json({ error: "تعذر تحميل ملخص المندوبين." }, { status: 500 });
  }
}
