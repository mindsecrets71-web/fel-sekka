import { AreaFareRevisionStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export async function POST(
  request: Request,
  context: RouteContext<"/api/admin/fares/[revisionId]/approve">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية اعتماد أسعار المشاوير." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { revisionId: rawRevisionId } = await context.params;
    const revisionId = Number(rawRevisionId);
    if (!Number.isInteger(revisionId) || revisionId < 1) {
      return NextResponse.json({ error: "رقم مراجعة السعر غير صالح." }, { status: 400 });
    }

    const result = await prisma.$transaction(
      async (transaction) => {
        const revision = await transaction.areaFareRevision.findUnique({
          where: { id: revisionId },
          select: { id: true, fareId: true, priceEgp: true, status: true },
        });
        if (!revision) return { error: "مقترح السعر غير موجود.", status: 404 as const };
        if (revision.status !== AreaFareRevisionStatus.PENDING) {
          return { error: "هذا المقترح لم يعد بانتظار الاعتماد.", status: 409 as const };
        }

        const now = new Date();
        await transaction.areaFareRevision.updateMany({
          where: {
            fareId: revision.fareId,
            id: { not: revision.id },
            status: {
              in: [AreaFareRevisionStatus.PENDING, AreaFareRevisionStatus.APPROVED],
            },
          },
          data: {
            status: AreaFareRevisionStatus.SUPERSEDED,
            reviewedByAdminId: admin.id,
            reviewedAt: now,
          },
        });
        await transaction.areaFare.update({
          where: { id: revision.fareId },
          data: { currentPriceEgp: revision.priceEgp },
        });
        await transaction.areaFareRevision.update({
          where: { id: revision.id },
          data: {
            status: AreaFareRevisionStatus.APPROVED,
            reviewedByAdminId: admin.id,
            reviewedAt: now,
          },
        });

        return { error: null, status: 200 as const };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ status: AreaFareRevisionStatus.APPROVED });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { error: "تغيرت حالة السعر بالتزامن. حدّث القائمة ثم أعد المحاولة." },
        { status: 409 },
      );
    }
    console.error("Failed to approve area fare proposal:", error);
    return NextResponse.json({ error: "تعذر اعتماد سعر المشوار." }, { status: 500 });
  }
}
