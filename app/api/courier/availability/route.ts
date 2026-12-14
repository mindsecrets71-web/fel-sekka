import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

const availabilitySchema = z.object({ isAvailable: z.boolean() }).strict();

export async function PATCH(request: Request) {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return NextResponse.json({ error: "البيانات ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = availabilitySchema.safeParse(input);
    if (!parsed.success) {
      return NextResponse.json({ error: "قيمة حالة التوفر غير صالحة." }, { status: 400 });
    }

    const updatedCourier = await prisma.$transaction(async (transaction) => {
      const currentCourier = await transaction.courier.findFirst({
        where: { id: access.courier.id, isActive: true },
        select: { isAvailable: true },
      });
      if (!currentCourier) return null;

      const data = {
        isAvailable: parsed.data.isAvailable,
        lastSeenAt: new Date(),
      };

      if (currentCourier.isAvailable === parsed.data.isAvailable) {
        return transaction.courier.update({
          where: { id: access.courier.id },
          data,
          select: { isAvailable: true, lastSeenAt: true },
        });
      }

      return transaction.courier.update({
        where: { id: access.courier.id },
        data: {
          ...data,
          availabilityEvents: { create: { isAvailable: parsed.data.isAvailable } },
        },
        select: { isAvailable: true, lastSeenAt: true },
      });
    });

    if (!updatedCourier) {
      return NextResponse.json({ error: "حساب المندوب غير متاح." }, { status: 403 });
    }

    return NextResponse.json(updatedCourier);
  } catch (error) {
    console.error("Failed to update courier availability:", error);
    return NextResponse.json({ error: "تعذر تحديث حالة التوفر." }, { status: 500 });
  }
}
