import { NextResponse } from "next/server";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const lastSeenAt = new Date();
    const updated = await prisma.courier.updateMany({
      where: { id: access.courier.id, isActive: true },
      data: { lastSeenAt },
    });
    if (updated.count !== 1) {
      return NextResponse.json({ error: "حساب المندوب غير متاح." }, { status: 403 });
    }

    return NextResponse.json(
      { courier: { ...access.courier, lastSeenAt } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load courier profile:", error);
    return NextResponse.json({ error: "تعذر تحميل بيانات المندوب." }, { status: 500 });
  }
}
