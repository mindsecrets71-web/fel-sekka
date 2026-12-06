import { AreaFareRevisionStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

const rejectionSchema = z.object({ reviewNote: z.string().trim().max(500).optional() }).strict();

export async function POST(
  request: Request,
  context: RouteContext<"/api/admin/fares/[revisionId]/reject">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية مراجعة أسعار المشاوير." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { revisionId: rawRevisionId } = await context.params;
    const revisionId = Number(rawRevisionId);
    if (!Number.isInteger(revisionId) || revisionId < 1) {
      return NextResponse.json({ error: "رقم مراجعة السعر غير صالح." }, { status: 400 });
    }

    let body: unknown = {};
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات المراجعة ليست بصيغة JSON صحيحة." }, { status: 400 });
    }
    const parsed = rejectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "تحقق من بيانات المراجعة." },
        { status: 400 },
      );
    }

    const result = await prisma.areaFareRevision.updateMany({
      where: { id: revisionId, status: AreaFareRevisionStatus.PENDING },
      data: {
        status: AreaFareRevisionStatus.REJECTED,
        reviewedByAdminId: admin.id,
        reviewedAt: new Date(),
        reviewNote: parsed.data.reviewNote || null,
      },
    });
    if (result.count !== 1) {
      return NextResponse.json(
        { error: "المقترح غير موجود أو لم يعد بانتظار المراجعة." },
        { status: 409 },
      );
    }

    return NextResponse.json({ status: AreaFareRevisionStatus.REJECTED });
  } catch (error) {
    console.error("Failed to reject area fare proposal:", error);
    return NextResponse.json({ error: "تعذر رفض مقترح سعر المشوار." }, { status: 500 });
  }
}
