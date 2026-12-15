import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { ACTIVE_COURIER_ORDER_STATUS_CODES } from "@/lib/dispatch";
import { prisma } from "@/lib/db";

const courierPasswordSchema = z
  .string()
  .min(8)
  .max(72)
  .refine((value) => /\p{L}/u.test(value) && /\d/.test(value));

const createCourierSchema = z
  .object({
    username: z.string().trim().min(2).max(50),
    fullName: z.string().trim().max(120).optional(),
    phone: z.string().trim().min(6).max(25),
    password: courierPasswordSchema,
  })
  .strict();

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة المندوبين." }, { status: 403 });
    }

    const [couriers, dailyDeliveries, activeOrders] = await Promise.all([
      prisma.courier.findMany({
        select: {
          id: true,
          username: true,
          fullName: true,
          isActive: true,
          isAvailable: true,
          lastSeenAt: true,
        },
        orderBy: [{ isActive: "desc" }, { username: "asc" }],
      }),
      prisma.$queryRaw<Array<{ courierId: string; deliveredToday: number }>>`
        SELECT "courierId", COUNT(*)::int AS "deliveredToday"
        FROM "DeliveryReport"
        WHERE "actor" = 'COURIER'
          AND "result" = 'DELIVERED'
          AND "createdAt" >= (
            (
              (NOW() AT TIME ZONE 'Africa/Cairo')::date::timestamp
              AT TIME ZONE 'Africa/Cairo'
            ) AT TIME ZONE 'UTC'
          )
        GROUP BY "courierId"
      `,
      prisma.order.groupBy({
        by: ["courierId"],
        where: {
          courierId: { not: null },
          status: { is: { code: { in: [...ACTIVE_COURIER_ORDER_STATUS_CODES] } } },
        },
        _count: { _all: true },
      }),
    ]);

    const deliveredCountByCourier = new Map(
      dailyDeliveries.map((item) => [item.courierId, item.deliveredToday]),
    );
    const activeOrderCountByCourier = new Map(
      activeOrders.flatMap((item) =>
        item.courierId ? [[item.courierId, item._count._all] as const] : [],
      ),
    );

    return NextResponse.json(
      {
        couriers: couriers.map((courier) => ({
          ...courier,
          lastSeenAt: courier.lastSeenAt?.toISOString() ?? null,
          deliveredToday: deliveredCountByCourier.get(courier.id) ?? 0,
          activeOrders: activeOrderCountByCourier.get(courier.id) ?? 0,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load couriers:", error);
    return NextResponse.json({ error: "تعذر تحميل بيانات المندوبين." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إضافة المندوبين." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "البيانات ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = createCourierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "أدخل اسم مستخدم ورقم هاتف صحيحين، وكلمة مرور من 8 أحرف تتضمن حرفًا ورقمًا." },
        { status: 400 },
      );
    }

    const existing = await prisma.courier.findFirst({
      where: {
        OR: [
          { username: { equals: parsed.data.username, mode: "insensitive" } },
          { phone: parsed.data.phone },
        ],
      },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "اسم المستخدم أو رقم الهاتف مستخدم بالفعل." },
        { status: 409 },
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const courier = await prisma.courier.create({
      data: {
        username: parsed.data.username,
        fullName: parsed.data.fullName || parsed.data.username,
        phone: parsed.data.phone,
        passwordHash,
        isActive: true,
        isAvailable: false,
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        isActive: true,
        isAvailable: true,
        lastSeenAt: true,
      },
    });

    return NextResponse.json(
      {
        courier: {
          ...courier,
          lastSeenAt: courier.lastSeenAt?.toISOString() ?? null,
          deliveredToday: 0,
          activeOrders: 0,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "اسم المستخدم أو رقم الهاتف مستخدم بالفعل." },
        { status: 409 },
      );
    }
    console.error("Failed to create courier:", error);
    return NextResponse.json({ error: "تعذر إنشاء حساب المندوب." }, { status: 500 });
  }
}
