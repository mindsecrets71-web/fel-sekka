import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

const updateAreaSchema = z
  .object({
    nameAr: z.string().trim().min(2).max(100).optional(),
    areaReferencePriceEgp: z.number().int().positive().max(1_000_000).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.nameAr !== undefined ||
      value.areaReferencePriceEgp !== undefined ||
      value.isActive !== undefined,
    { message: "أرسل حقلًا واحدًا على الأقل للتحديث." },
  );

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/admin/areas/manage/[areaId]">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية تعديل المناطق." }, { status: 403 });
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
      return NextResponse.json({ error: "بيانات المنطقة ليست بصيغة JSON صحيحة." }, { status: 400 });
    }
    const parsed = updateAreaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "تحقق من بيانات المنطقة." },
        { status: 400 },
      );
    }

    const data: {
      nameAr?: string;
      areaReferencePriceEgp?: number | null;
      isActive?: boolean;
    } = {};
    if (parsed.data.nameAr !== undefined) data.nameAr = parsed.data.nameAr;
    if (parsed.data.areaReferencePriceEgp !== undefined) {
      data.areaReferencePriceEgp = parsed.data.areaReferencePriceEgp;
    }
    if (parsed.data.isActive !== undefined) data.isActive = parsed.data.isActive;

    const updated = await prisma.area.updateMany({
      where: { id: areaId, governorate: { nameAr: "السويس" } },
      data,
    });
    if (updated.count !== 1) {
      return NextResponse.json({ error: "المنطقة غير موجودة." }, { status: 404 });
    }

    const area = await prisma.area.findUniqueOrThrow({
      where: { id: areaId },
      select: { id: true, nameAr: true, isActive: true, areaReferencePriceEgp: true },
    });
    return NextResponse.json(area);
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "يوجد بالفعل منطقة بهذا الاسم في محافظة السويس." }, { status: 409 });
    }
    console.error("Failed to update area management data:", error);
    return NextResponse.json({ error: "تعذر تعديل المنطقة." }, { status: 500 });
  }
}
