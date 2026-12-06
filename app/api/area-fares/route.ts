import { AreaFareRevisionStatus } from "@prisma/client";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getActiveCustomerAccess } from "@/lib/customer-session";
import {
  getCurrentApprovedPairPrice,
  lookupApprovedPairFare,
} from "@/lib/area-fare-pairs";
import { prisma } from "@/lib/db";

const areaIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .refine((value) => Number.isSafeInteger(value));

export async function GET(request: Request) {
  await connection();

  let access: Awaited<ReturnType<typeof getActiveCustomerAccess>>;
  try {
    access = await getActiveCustomerAccess();
  } catch (error) {
    console.error("Failed to authenticate area fare lookup:", error);
    return NextResponse.json({ error: "تعذر التحقق من حساب العميل." }, { status: 500 });
  }
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const searchParams = new URL(request.url).searchParams;
    const pickupAreaId = areaIdSchema.safeParse(searchParams.get("pickupAreaId"));
    const dropoffAreaId = areaIdSchema.safeParse(searchParams.get("dropoffAreaId"));
    if (!pickupAreaId.success || !dropoffAreaId.success) {
      return NextResponse.json(
        { error: "معرّفا منطقتي الاستلام والتسليم غير صالحين." },
        { status: 400 },
      );
    }

    const governorate = await prisma.governorate.findUnique({
      where: { nameAr: "السويس" },
      select: { id: true, isActive: true },
    });
    if (!governorate?.isActive) {
      return NextResponse.json(
        { error: "محافظة السويس غير متاحة حاليًا." },
        { status: 409 },
      );
    }

    const requestedIds = [...new Set([pickupAreaId.data, dropoffAreaId.data])];
    const areas = await prisma.area.findMany({
      where: {
        id: { in: requestedIds },
        governorateId: governorate.id,
        isActive: true,
      },
      select: { id: true },
    });
    if (areas.length !== requestedIds.length) {
      return NextResponse.json(
        { error: "إحدى المنطقتين غير موجودة أو غير متاحة." },
        { status: 400 },
      );
    }

    const priceEgp = await lookupApprovedPairFare(
      pickupAreaId.data,
      dropoffAreaId.data,
      async (pair) => {
        const fare = await prisma.areaFare.findUnique({
          where: { lowerAreaId_upperAreaId: pair },
          select: {
            currentPriceEgp: true,
            revisions: {
              where: { status: AreaFareRevisionStatus.APPROVED },
              orderBy: { reviewedAt: "desc" },
              take: 1,
              select: { priceEgp: true },
            },
          },
        });
        const approvedPrice = fare?.revisions[0]?.priceEgp;
        return getCurrentApprovedPairPrice(
          fare?.currentPriceEgp?.toFixed(2) ?? null,
          approvedPrice?.toFixed(2) ?? null,
        );
      },
    );

    return NextResponse.json(
      priceEgp
        ? { available: true, priceEgp, currency: "EGP" }
        : {
            available: false,
            priceEgp: null,
            message: "سعر المشوار بين المنطقتين غير متاح حاليًا.",
          },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to look up approved area fare:", error);
    return NextResponse.json(
      { error: "تعذر تحميل سعر المشوار حاليًا. حاول مرة أخرى." },
      { status: 500 },
    );
  }
}
