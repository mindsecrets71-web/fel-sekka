import { NextResponse } from "next/server";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const [stats] = await prisma.$queryRaw<Array<{ deliveredToday: number }>>`
      SELECT COUNT(*)::int AS "deliveredToday"
      FROM "DeliveryReport"
      WHERE "courierId" = ${access.courier.id}
        AND "actor" = 'COURIER'
        AND "result" = 'DELIVERED'
        AND "createdAt" >= (
          (date_trunc('day', NOW() AT TIME ZONE 'Africa/Cairo')
          AT TIME ZONE 'Africa/Cairo')
          AT TIME ZONE 'UTC'
        )
    `;

    return NextResponse.json(
      { deliveredToday: stats?.deliveredToday ?? 0 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load courier statistics:", error);
    return NextResponse.json({ error: "تعذر تحميل إحصائيات المندوب." }, { status: 500 });
  }
}
