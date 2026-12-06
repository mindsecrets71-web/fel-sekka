import { connection, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getRoadDistanceMeters, isRoadRoutingConfigured, RoutingNotConfiguredError } from "@/lib/road-routing";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  await connection();

  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة المناطق." }, { status: 403 });
    }

    if (!isRoadRoutingConfigured()) {
      return NextResponse.json(
        { error: "أضف إعداد خدمة المسارات قبل اختبار المسافة." },
        { status: 503 },
      );
    }

    const { searchParams } = new URL(request.url);
    const originId = Number(searchParams.get("originId"));
    const destinationId = Number(searchParams.get("destinationId"));
    if (
      !Number.isInteger(originId) ||
      originId < 1 ||
      !Number.isInteger(destinationId) ||
      destinationId < 1 ||
      originId === destinationId
    ) {
      return NextResponse.json({ error: "اختر منطقتين مختلفتين وصالحتين." }, { status: 400 });
    }

    const areas = await prisma.area.findMany({
      where: {
        id: { in: [originId, destinationId] },
        isActive: true,
        coordinateStatus: "APPROVED",
        latitude: { not: null },
        longitude: { not: null },
        governorate: { nameAr: "السويس", isActive: true },
      },
      select: { id: true, nameAr: true, latitude: true, longitude: true },
    });
    if (areas.length !== 2) {
      return NextResponse.json(
        { error: "اختبار المسافة يتطلب إحداثيات معتمدة للمنطقتين." },
        { status: 409 },
      );
    }

    const origin = areas.find((area) => area.id === originId);
    const destination = areas.find((area) => area.id === destinationId);
    if (!origin || !destination || !origin.latitude || !origin.longitude || !destination.latitude || !destination.longitude) {
      return NextResponse.json(
        { error: "إحداثيات إحدى المنطقتين غير مكتملة." },
        { status: 409 },
      );
    }

    const distanceMeters = await getRoadDistanceMeters(
      { latitude: Number(origin.latitude), longitude: Number(origin.longitude) },
      { latitude: Number(destination.latitude), longitude: Number(destination.longitude) },
    );

    return NextResponse.json(
      {
        origin: origin.nameAr,
        destination: destination.nameAr,
        distanceMeters,
        distanceKm: distanceMeters / 1000,
        fareCalculated: false,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof RoutingNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("Road distance test failed:", error);
    return NextResponse.json({ error: "فشل اختبار مسافة الطريق." }, { status: 502 });
  }
}
