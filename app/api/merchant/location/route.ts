import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const locationSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/i),
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
  })
  .strict();

export async function POST(request: Request) {
  await connection();
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "بيانات الموقع ليست بصيغة JSON صحيحة." },
      { status: 400 },
    );
  }

  const parsed = locationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "إحداثيات الموقع غير صالحة." }, { status: 400 });
  }

  try {
    const updated = await prisma.merchant.updateMany({
      where: { token: parsed.data.token, isActive: true },
      data: {
        pickupLatitude: parsed.data.lat,
        pickupLongitude: parsed.data.lng,
      },
    });
    if (updated.count !== 1) {
      return NextResponse.json({ error: "رابط غير صالح." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      pickupLatitude: parsed.data.lat,
      pickupLongitude: parsed.data.lng,
    });
  } catch (error) {
    console.error("Failed to save merchant pickup location:", error);
    return NextResponse.json({ error: "تعذر حفظ موقع المحل." }, { status: 500 });
  }
}
