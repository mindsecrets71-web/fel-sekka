import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

const createMerchantSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    pickupAreaId: z.number().int().positive(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
  })
  .strict()
  .refine(
    ({ latitude, longitude }) =>
      (latitude === undefined || latitude === null) ===
      (longitude === undefined || longitude === null),
    { message: "أرسل إحداثيي الموقع معًا أو اتركهما فارغين." },
  );

export async function GET() {
  await connection();

  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة المحلات." }, { status: 403 });
    }

    const [merchants, areas] = await Promise.all([
      prisma.merchant.findMany({
        select: {
          id: true,
          name: true,
          phone: true,
          token: true,
          isActive: true,
          createdAt: true,
          pickupArea: {
            select: {
              id: true,
              nameAr: true,
              governorate: { select: { nameAr: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.area.findMany({
        where: { isActive: true, governorate: { isActive: true } },
        select: {
          id: true,
          nameAr: true,
          governorate: { select: { nameAr: true } },
        },
        orderBy: { nameAr: "asc" },
      }),
    ]);

    return NextResponse.json(
      {
        merchants: merchants.map((merchant) => ({
          ...merchant,
          createdAt: merchant.createdAt.toISOString(),
        })),
        areas: areas.map((area) => ({
          id: area.id,
          nameAr: area.nameAr,
          governorateName: area.governorate.nameAr,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load merchants:", error);
    return NextResponse.json({ error: "تعذر تحميل بيانات المحلات." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إضافة المحلات." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات المحل ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = createMerchantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "أدخل اسم المحل واختر منطقة استلام صالحة." },
        { status: 400 },
      );
    }

    const pickupArea = await prisma.area.findFirst({
      where: {
        id: parsed.data.pickupAreaId,
        isActive: true,
        governorate: { isActive: true },
      },
      select: { id: true },
    });
    if (!pickupArea) {
      return NextResponse.json(
        { error: "منطقة الاستلام غير موجودة أو غير متاحة." },
        { status: 400 },
      );
    }

    const merchant = await prisma.merchant.create({
      data: {
        name: parsed.data.name,
        token: randomBytes(32).toString("hex"),
        pickupAreaId: pickupArea.id,
        latitude:
          parsed.data.latitude == null ? null : new Prisma.Decimal(parsed.data.latitude),
        longitude:
          parsed.data.longitude == null ? null : new Prisma.Decimal(parsed.data.longitude),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        token: true,
        isActive: true,
        createdAt: true,
        pickupArea: {
          select: {
            id: true,
            nameAr: true,
            governorate: { select: { nameAr: true } },
          },
        },
      },
    });

    return NextResponse.json(
      {
        merchant: {
          ...merchant,
          createdAt: merchant.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Failed to create merchant:", error);
    return NextResponse.json({ error: "تعذر إضافة المحل." }, { status: 500 });
  }
}
