import { NextResponse } from "next/server";
import { getApprovedAreaFare } from "@/lib/approved-area-fares";
import { getAreaPairFare } from "@/lib/area-reference-fares";
import { prisma } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const pickupAreaId = searchParams.get("pickupAreaId");
  const dropoffAreaId = searchParams.get("dropoffAreaId");

  const parsedPickupAreaId = pickupAreaId ? Number(pickupAreaId) : null;
  const parsedDropoffAreaId = dropoffAreaId ? Number(dropoffAreaId) : null;
  if (
    (parsedPickupAreaId !== null &&
      (!Number.isSafeInteger(parsedPickupAreaId) || parsedPickupAreaId < 1)) ||
    (parsedDropoffAreaId !== null &&
      (!Number.isSafeInteger(parsedDropoffAreaId) || parsedDropoffAreaId < 1))
  ) {
    return NextResponse.json({ error: "رقم إحدى المنطقتين غير صالح." }, { status: 400 });
  }
  if (parsedPickupAreaId === null && parsedDropoffAreaId === null) {
    return NextResponse.json({ available: false, message: "اختر موقع الاستلام والتسليم أولاً." });
  }

  try {
    const areaIds = [parsedPickupAreaId, parsedDropoffAreaId].filter(
      (areaId): areaId is number => areaId !== null,
    );
    const areas = await prisma.area.findMany({
      where: { id: { in: areaIds } },
      select: { areaReferencePriceEgp: true },
    });
    if (areas.length !== new Set(areaIds).size) {
      return NextResponse.json({ available: false, message: "إحدى المناطق غير موجودة." });
    }

    let finalPrice: number | null = null;
    if (parsedPickupAreaId !== null && parsedDropoffAreaId !== null) {
      const pickupArea = await prisma.area.findUnique({
        where: { id: parsedPickupAreaId },
        select: { areaReferencePriceEgp: true },
      });
      const dropoffArea = await prisma.area.findUnique({
        where: { id: parsedDropoffAreaId },
        select: { areaReferencePriceEgp: true },
      });
      if (!pickupArea || !dropoffArea) {
        return NextResponse.json({ available: false, message: "إحدى المناطق غير موجودة." });
      }
      const approvedPairPrice = await getApprovedAreaFare(
        prisma,
        parsedPickupAreaId,
        parsedDropoffAreaId,
      );
      finalPrice = getAreaPairFare(
        approvedPairPrice,
        pickupArea.areaReferencePriceEgp,
        dropoffArea.areaReferencePriceEgp,
      );
    } else {
      finalPrice = areas[0]?.areaReferencePriceEgp ?? null;
    }

    if (finalPrice === null) {
      return NextResponse.json({ available: false, message: "السعر غير متاح لهذه المنطقة." });
    }

    return NextResponse.json({
      available: true,
      priceEgp: finalPrice.toFixed(2),
      currency: "EGP",
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ available: false, message: "تعذر جلب السعر." }, { status: 500 });
  }
}