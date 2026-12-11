import { NextResponse } from "next/server";
import { getApprovedAreaFare } from "@/lib/approved-area-fares";
import { getAreaPairFare } from "@/lib/area-reference-fares";
import { prisma } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const pickupAreaId = searchParams.get("pickupAreaId");
  const dropoffAreaId = searchParams.get("dropoffAreaId");

  if (!pickupAreaId || !dropoffAreaId) {
    return NextResponse.json({ available: false, message: "اختر المنطقتين أولاً." });
  }

  const parsedPickupAreaId = Number(pickupAreaId);
  const parsedDropoffAreaId = Number(dropoffAreaId);
  if (
    !Number.isSafeInteger(parsedPickupAreaId) ||
    parsedPickupAreaId < 1 ||
    !Number.isSafeInteger(parsedDropoffAreaId) ||
    parsedDropoffAreaId < 1
  ) {
    return NextResponse.json({ error: "رقم إحدى المنطقتين غير صالح." }, { status: 400 });
  }

  try {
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
    const finalPrice = getAreaPairFare(
      approvedPairPrice,
      pickupArea.areaReferencePriceEgp,
      dropoffArea.areaReferencePriceEgp,
    );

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