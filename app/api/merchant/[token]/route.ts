import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  await connection();

  try {
    const { token } = await params;
    const merchant = await prisma.merchant.findUnique({
      where: { token },
      select: {
        id: true,
        name: true,
        isActive: true,
        latitude: true,
        longitude: true,
        pickupLatitude: true,
        pickupLongitude: true,
        pickupArea: {
          select: {
            id: true,
            nameAr: true,
            isActive: true,
            governorate: { select: { nameAr: true, isActive: true } },
          },
        },
      },
    });

    if (!merchant?.isActive) {
      return NextResponse.json({ error: "رابط غير صالح." }, { status: 404 });
    }
    if (!merchant.pickupArea.isActive || !merchant.pickupArea.governorate.isActive) {
      return NextResponse.json(
        { error: "منطقة الاستلام غير متاحة حاليًا." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        merchant: {
          id: merchant.id,
          name: merchant.name,
          latitude: merchant.latitude === null ? null : Number(merchant.latitude),
          longitude: merchant.longitude === null ? null : Number(merchant.longitude),
          pickupLatitude: merchant.pickupLatitude,
          pickupLongitude: merchant.pickupLongitude,
          pickupArea: {
            id: merchant.pickupArea.id,
            nameAr: merchant.pickupArea.nameAr,
            governorateName: merchant.pickupArea.governorate.nameAr,
          },
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load merchant portal:", error);
    return NextResponse.json({ error: "تعذر تحميل بيانات المحل." }, { status: 500 });
  }
}
