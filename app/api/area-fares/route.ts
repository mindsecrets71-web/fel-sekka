import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const pickupAreaId = searchParams.get("pickupAreaId");
  const dropoffAreaId = searchParams.get("dropoffAreaId");

  if (!pickupAreaId || !dropoffAreaId) {
    return NextResponse.json({ available: false, message: "اختر المنطقتين أولاً." });
  }

  try {
    const pickupArea = await prisma.area.findUnique({
      where: { id: Number(pickupAreaId) },
      select: { areaReferencePriceEgp: true },
    });
    const dropoffArea = await prisma.area.findUnique({
      where: { id: Number(dropoffAreaId) },
      select: { areaReferencePriceEgp: true },
    });

    if (!pickupArea || !dropoffArea) {
      return NextResponse.json({ available: false, message: "إحدى المناطق غير موجودة." });
    }

    const pickupPrice = pickupArea.areaReferencePriceEgp ?? 0;
    const dropoffPrice = dropoffArea.areaReferencePriceEgp ?? 0;

    // السعر هو الأعلى بين سعري المنطقتين
    const finalPrice = Math.max(pickupPrice, dropoffPrice);

    if (finalPrice === 0) {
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