import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

const coordinatesSchema = z
  .object({
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    coordinateSource: z.string().trim().max(500),
  })
  .strict()
  .refine(({ latitude, longitude }) => (latitude === null) === (longitude === null), {
    message: "أدخل خط العرض والطول معًا أو اتركهما فارغين.",
  })
  .refine(
    ({ latitude, longitude, coordinateSource }) =>
      latitude === null || (longitude !== null && coordinateSource.trim().length >= 4),
    { message: "أضف مصدرًا موثقًا للإحداثيات قبل إرسالها للمراجعة." },
  );

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/admin/areas/[areaId]">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة المناطق." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { areaId: rawAreaId } = await context.params;
    const areaId = Number(rawAreaId);
    if (!Number.isInteger(areaId) || areaId < 1) {
      return NextResponse.json({ error: "رقم المنطقة غير صالح." }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات الإحداثيات ليست JSON صحيحة." }, { status: 400 });
    }

    const parsed = coordinatesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "تحقق من بيانات الإحداثيات." },
        { status: 400 },
      );
    }

    const hasCoordinates =
      parsed.data.latitude !== null && parsed.data.longitude !== null;
    const updated = await prisma.area.updateMany({
      where: {
        id: areaId,
        isActive: true,
        governorate: { nameAr: "السويس", isActive: true },
      },
      data: {
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        coordinateSource: hasCoordinates ? parsed.data.coordinateSource : null,
        coordinateStatus: hasCoordinates ? "UNDER_REVIEW" : "NOT_ADDED",
        coordinatesSubmittedAt: hasCoordinates ? new Date() : null,
        coordinatesSubmittedByAdminId: hasCoordinates ? admin.id : null,
        coordinatesReviewedAt: null,
        coordinatesReviewedByAdminId: null,
      },
    });

    if (updated.count !== 1) {
      return NextResponse.json({ error: "المنطقة غير موجودة أو غير متاحة." }, { status: 404 });
    }

    const area = await prisma.area.findUniqueOrThrow({
      where: { id: areaId },
      select: {
        id: true,
        nameAr: true,
        areaReferencePriceEgp: true,
        latitude: true,
        longitude: true,
        coordinateStatus: true,
        coordinateSource: true,
        coordinatesSubmittedAt: true,
        coordinatesReviewedAt: true,
      },
    });

    return NextResponse.json({
      ...area,
      latitude: area.latitude === null ? null : Number(area.latitude),
      longitude: area.longitude === null ? null : Number(area.longitude),
    });
  } catch (error) {
    console.error("Failed to save area coordinates:", error);
    return NextResponse.json({ error: "تعذر حفظ الإحداثيات." }, { status: 500 });
  }
}
