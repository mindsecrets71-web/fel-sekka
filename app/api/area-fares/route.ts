import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAreaReferenceFare } from "@/lib/area-reference-fares";

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const pickupAreaIdValue = searchParams.get("pickupAreaId");
  const dropoffAreaIdValue = searchParams.get("dropoffAreaId");

  if (
    !pickupAreaIdValue ||
    !/^[1-9]\d*$/.test(pickupAreaIdValue) ||
    !dropoffAreaIdValue ||
    !/^[1-9]\d*$/.test(dropoffAreaIdValue)
  ) {
    return NextResponse.json(
      { error: "اختر منطقة الاستلام ومنطقة التسليم." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const pickupAreaId = Number(pickupAreaIdValue);
  const dropoffAreaId = Number(dropoffAreaIdValue);
  if (!Number.isSafeInteger(pickupAreaId) || !Number.isSafeInteger(dropoffAreaId)) {
    return NextResponse.json(
      { error: "اختر منطقة الاستلام ومنطقة التسليم." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const governorate = await prisma.governorate.findUnique({
      where: { nameAr: "السويس" },
      select: { id: true, isActive: true },
    });
    if (!governorate?.isActive) {
      return NextResponse.json(
        { error: "السعر غير متاح" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    const areas = await prisma.area.findMany({
      where: {
        id: { in: [pickupAreaId, dropoffAreaId] },
        governorateId: governorate.id,
        isActive: true,
      },
      select: { id: true, areaReferencePriceEgp: true },
    });
    const areasById = new Map(areas.map((area) => [area.id, area]));
    const pickupArea = areasById.get(pickupAreaId);
    const dropoffArea = areasById.get(dropoffAreaId);
    const fare = getAreaReferenceFare(
      pickupArea?.areaReferencePriceEgp ?? null,
      dropoffArea?.areaReferencePriceEgp ?? null,
    );

    if (fare === null) {
      return NextResponse.json(
        { error: "السعر غير متاح" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { available: true, priceEgp: fare.toFixed(2), currency: "EGP" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load area reference fare:", error);
    return NextResponse.json(
      { error: "تعذر التحقق من السعر حاليًا." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}