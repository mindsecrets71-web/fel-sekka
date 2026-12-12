import { Prisma } from "@prisma/client";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ token: string }> };

const locationSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  })
  .strict();

function locationResponse(latitude: Prisma.Decimal, longitude: Prisma.Decimal) {
  return NextResponse.json({
    success: true,
    latitude: Number(latitude),
    longitude: Number(longitude),
  });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  await connection();
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "بيانات الموقع ليست بصيغة JSON صحيحة." }, { status: 400 });
  }

  const parsed = locationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "إحداثيات الموقع غير صالحة." }, { status: 400 });
  }

  try {
    const { token } = await params;
    const merchant = await prisma.merchant.findUnique({
      where: { token },
      select: { id: true, isActive: true, latitude: true, longitude: true },
    });
    if (!merchant?.isActive) {
      return NextResponse.json({ error: "رابط غير صالح." }, { status: 404 });
    }

    if (merchant.latitude !== null && merchant.longitude !== null) {
      return locationResponse(merchant.latitude, merchant.longitude);
    }

    const updated = await prisma.merchant.updateMany({
      where: {
        id: merchant.id,
        isActive: true,
        OR: [{ latitude: null }, { longitude: null }],
      },
      data: {
        latitude: new Prisma.Decimal(parsed.data.latitude),
        longitude: new Prisma.Decimal(parsed.data.longitude),
      },
    });
    if (updated.count === 1) {
      return NextResponse.json({
        success: true,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
      });
    }

    const currentMerchant = await prisma.merchant.findUnique({
      where: { id: merchant.id },
      select: { isActive: true, latitude: true, longitude: true },
    });
    if (!currentMerchant?.isActive) {
      return NextResponse.json({ error: "رابط غير صالح." }, { status: 404 });
    }
    if (currentMerchant.latitude !== null && currentMerchant.longitude !== null) {
      return locationResponse(currentMerchant.latitude, currentMerchant.longitude);
    }

    return NextResponse.json(
      { error: "تعذر حفظ الموقع. حاول مرة أخرى." },
      { status: 409 },
    );
  } catch (error) {
    console.error("Failed to save merchant location:", error);
    return NextResponse.json({ error: "تعذر حفظ موقع المحل." }, { status: 500 });
  }
}
