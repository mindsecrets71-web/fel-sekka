import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { listManagedSuezAreas } from "@/lib/admin-area-management";
import { prisma } from "@/lib/db";

const createAreaSchema = z
  .object({
    nameAr: z.string().trim().min(2).max(100),
    areaReferencePriceEgp: z.number().int().positive().max(1_000_000).nullable(),
  })
  .strict();

export async function GET() {
  await connection();
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة المناطق." }, { status: 403 });
    }

    const areas = await listManagedSuezAreas();
    if (!areas) {
      return NextResponse.json({ error: "محافظة السويس غير مهيأة." }, { status: 409 });
    }
    return NextResponse.json({ areas }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to load area management data:", error);
    return NextResponse.json({ error: "تعذر تحميل بيانات المناطق." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إضافة المناطق." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات المنطقة ليست بصيغة JSON صحيحة." }, { status: 400 });
    }
    const parsed = createAreaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "تحقق من اسم المنطقة والسعر المرجعي." }, { status: 400 });
    }

    const governorate = await prisma.governorate.findUnique({
      where: { nameAr: "السويس" },
      select: { id: true, isActive: true },
    });
    if (!governorate?.isActive) {
      return NextResponse.json({ error: "محافظة السويس غير متاحة حاليًا." }, { status: 409 });
    }

    const area = await prisma.area.create({
      data: {
        governorateId: governorate.id,
        nameAr: parsed.data.nameAr,
        areaReferencePriceEgp: parsed.data.areaReferencePriceEgp,
      },
      select: { id: true, nameAr: true, isActive: true, areaReferencePriceEgp: true },
    });
    return NextResponse.json(area, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "يوجد بالفعل منطقة بهذا الاسم في محافظة السويس." }, { status: 409 });
    }
    console.error("Failed to create area:", error);
    return NextResponse.json({ error: "تعذر إضافة المنطقة." }, { status: 500 });
  }
}
