import { NextResponse } from "next/server";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export async function POST(
  _request: Request,
  context: RouteContext<"/api/admin/areas/[areaId]/approve">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة المناطق." }, { status: 403 });
    }
    if (!isSameOriginRequest(_request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { areaId: rawAreaId } = await context.params;
    const areaId = Number(rawAreaId);
    if (!Number.isInteger(areaId) || areaId < 1) {
      return NextResponse.json({ error: "رقم المنطقة غير صالح." }, { status: 400 });
    }

    const updated = await prisma.area.updateMany({
      where: {
        id: areaId,
        isActive: true,
        coordinateStatus: "UNDER_REVIEW",
        latitude: { not: null },
        longitude: { not: null },
        coordinateSource: { not: null },
        governorate: { nameAr: "السويس", isActive: true },
      },
      data: {
        coordinateStatus: "APPROVED",
        coordinatesReviewedAt: new Date(),
        coordinatesReviewedByAdminId: admin.id,
      },
    });

    if (updated.count !== 1) {
      return NextResponse.json(
        { error: "لا يمكن اعتماد المنطقة قبل إرسال إحداثياتها ومصدرها للمراجعة." },
        { status: 409 },
      );
    }

    return NextResponse.json({ status: "APPROVED" });
  } catch (error) {
    console.error("Failed to approve area coordinates:", error);
    return NextResponse.json({ error: "تعذر اعتماد الإحداثيات." }, { status: 500 });
  }
}
