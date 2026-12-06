import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

const referencePriceSchema = z
  .object({
    areaReferencePriceEgp: z.number().int().min(1).max(1_000_000),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/admin/areas/[areaId]/reference-price">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية تعديل الأسعار المرجعية." }, { status: 403 });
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
      return NextResponse.json({ error: "بيانات السعر ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = referencePriceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "أدخل سعرًا صحيحًا بالجنيه." },
        { status: 400 },
      );
    }

    const updated = await prisma.area.updateMany({
      where: {
        id: areaId,
        governorate: { nameAr: "السويس", isActive: true },
      },
      data: { areaReferencePriceEgp: parsed.data.areaReferencePriceEgp },
    });
    if (updated.count !== 1) {
      return NextResponse.json({ error: "المنطقة غير موجودة في محافظة السويس." }, { status: 404 });
    }

    const area = await prisma.area.findUniqueOrThrow({
      where: { id: areaId },
      select: { id: true, nameAr: true, isActive: true, areaReferencePriceEgp: true },
    });
    return NextResponse.json(area);
  } catch (error) {
    console.error("Failed to update area reference price:", error);
    return NextResponse.json({ error: "تعذر حفظ السعر المرجعي للمنطقة." }, { status: 500 });
  }
}
