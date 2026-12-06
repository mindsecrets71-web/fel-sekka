import { NextResponse } from "next/server";
import { AreaFareRevisionStatus, Prisma } from "@prisma/client";
import { connection } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { listAdminFares } from "@/lib/admin-fares";
import { canonicalizeAreaPair } from "@/lib/area-fare-pairs";
import { prisma } from "@/lib/db";

const proposalSchema = z
  .object({
    firstAreaId: z.number().int().positive(),
    secondAreaId: z.number().int().positive(),
    priceEgp: z
      .string()
      .regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/)
      .refine((value) => Number(value) > 0, "أدخل سعرًا أكبر من صفر."),
    proposalReason: z.string().trim().max(500).optional(),
  })
  .strict();

const fareIdSchema = z.object({ fareId: z.number().int().positive() }).strict();

export async function GET() {
  try {
    await connection();
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة أسعار المشاوير." }, { status: 403 });
    }

    return NextResponse.json(await listAdminFares());
  } catch (error) {
    console.error("Failed to load admin area fares:", error);
    return NextResponse.json({ error: "تعذر تحميل أسعار المشاوير." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة أسعار المشاوير." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات السعر ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = proposalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "تحقق من بيانات السعر." },
        { status: 400 },
      );
    }

    const { firstAreaId, secondAreaId, priceEgp, proposalReason } = parsed.data;
    const requestedIds = [...new Set([firstAreaId, secondAreaId])];
    const governorate = await prisma.governorate.findUnique({
      where: { nameAr: "السويس" },
      select: { id: true, isActive: true },
    });
    if (!governorate?.isActive) {
      return NextResponse.json({ error: "محافظة السويس غير متاحة حاليًا." }, { status: 409 });
    }

    const areas = await prisma.area.findMany({
      where: {
        id: { in: requestedIds },
        isActive: true,
        governorateId: governorate.id,
      },
      select: { id: true },
    });
    if (areas.length !== requestedIds.length) {
      return NextResponse.json({ error: "إحدى المنطقتين غير موجودة أو غير متاحة." }, { status: 400 });
    }

    const pair = canonicalizeAreaPair(firstAreaId, secondAreaId);
    const revision = await prisma.$transaction(
      async (transaction) => {
        const fare = await transaction.areaFare.upsert({
          where: { lowerAreaId_upperAreaId: pair },
          create: pair,
          update: {},
          select: { id: true },
        });
        const reviewedAt = new Date();

        await transaction.areaFareRevision.updateMany({
          where: {
            fareId: fare.id,
            status: {
              in: [AreaFareRevisionStatus.PENDING, AreaFareRevisionStatus.APPROVED],
            },
          },
          data: {
            status: AreaFareRevisionStatus.SUPERSEDED,
            reviewedByAdminId: admin.id,
            reviewedAt,
          },
        });

        const approvedRevision = await transaction.areaFareRevision.create({
          data: {
            fareId: fare.id,
            priceEgp: new Prisma.Decimal(priceEgp),
            status: AreaFareRevisionStatus.APPROVED,
            proposalReason: proposalReason || null,
            proposedByAdminId: admin.id,
            reviewedByAdminId: admin.id,
            reviewedAt,
          },
          select: { id: true, priceEgp: true, status: true },
        });

        await transaction.areaFare.update({
          where: { id: fare.id },
          data: { currentPriceEgp: approvedRevision.priceEgp },
        });
        return approvedRevision;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return NextResponse.json(
      { ...revision, priceEgp: revision.priceEgp.toFixed(2) },
      { status: 201 },
    );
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
    console.error("Failed to save area fare:", error);
    return NextResponse.json({ error: "تعذر حفظ سعر المشوار." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية حذف أسعار المشاوير." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات السعر ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = fareIdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "رقم سعر المشوار غير صالح." }, { status: 400 });
    }

    const result = await prisma.$transaction(
      async (transaction) => {
        const fare = await transaction.areaFare.findUnique({
          where: { id: parsed.data.fareId },
          select: { id: true, currentPriceEgp: true },
        });
        if (!fare) return { kind: "not-found" as const };
        if (fare.currentPriceEgp === null) return { kind: "already-unavailable" as const };

        const reviewedAt = new Date();
        await transaction.areaFareRevision.updateMany({
          where: {
            fareId: fare.id,
            status: {
              in: [AreaFareRevisionStatus.PENDING, AreaFareRevisionStatus.APPROVED],
            },
          },
          data: {
            status: AreaFareRevisionStatus.SUPERSEDED,
            reviewedByAdminId: admin.id,
            reviewedAt,
          },
        });
        await transaction.areaFare.update({
          where: { id: fare.id },
          data: { currentPriceEgp: null },
        });
        return { kind: "deleted" as const };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if (result.kind === "not-found") {
      return NextResponse.json({ error: "سعر المشوار غير موجود." }, { status: 404 });
    }
    if (result.kind === "already-unavailable") {
      return NextResponse.json({ deleted: true, alreadyUnavailable: true });
    }
    return NextResponse.json({ deleted: true });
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
    console.error("Failed to delete area fare:", error);
    return NextResponse.json({ error: "تعذر حذف سعر المشوار." }, { status: 500 });
  }
}
