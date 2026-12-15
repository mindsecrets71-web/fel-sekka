import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

const courierPasswordSchema = z
  .string()
  .min(8)
  .max(72)
  .refine((value) => /\p{L}/u.test(value) && /\d/.test(value));

const updateCourierSchema = z.union([
  z.object({ isActive: z.boolean() }).strict(),
  z.object({ password: courierPasswordSchema }).strict(),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية تعديل المندوبين." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { id } = await context.params;
    if (!id.trim()) {
      return NextResponse.json({ error: "معرّف المندوب غير صالح." }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "البيانات ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = updateCourierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "أرسل حالة التفعيل أو كلمة مرور من 8 أحرف تتضمن حرفًا ورقمًا." },
        { status: 400 },
      );
    }

    if ("password" in parsed.data) {
      const passwordHash = await bcrypt.hash(parsed.data.password, 12);
      const updated = await prisma.courier.updateMany({
        where: { id },
        data: { passwordHash },
      });
      if (updated.count !== 1) {
        return NextResponse.json({ error: "المندوب غير موجود." }, { status: 404 });
      }
      return NextResponse.json({ success: true });
    }

    if (!("isActive" in parsed.data)) {
      return NextResponse.json({ error: "بيانات التحديث غير صالحة." }, { status: 400 });
    }
    const isActive = parsed.data.isActive;

    const updateResult = await prisma.$transaction(async (transaction) => {
      const current = await transaction.courier.findUnique({
        where: { id },
        select: { isAvailable: true },
      });
      if (!current) return { kind: "not-found" as const };

      if (!isActive) {
        const activeAssignment = await transaction.deliveryAssignment.findFirst({
          where: { courierId: id, releasedAt: null },
          select: { id: true },
        });
        if (activeAssignment) return { kind: "active-assignment" as const };
      }

      const courier = await transaction.courier.update({
        where: { id },
        data: isActive
          ? { isActive: true }
          : { isActive: false, isAvailable: false },
        select: { id: true, isActive: true, isAvailable: true },
      });

      if (!isActive && current.isAvailable) {
        await transaction.courierAvailabilityEvent.create({
          data: { courierId: id, isAvailable: false },
        });
      }

      return { kind: "updated" as const, courier };
    });

    if (updateResult.kind === "not-found") {
      return NextResponse.json({ error: "المندوب غير موجود." }, { status: 404 });
    }
    if (updateResult.kind === "active-assignment") {
      return NextResponse.json(
        { error: "لا يمكن إيقاف المندوب قبل إغلاق الطلب النشط." },
        { status: 409 },
      );
    }
    return NextResponse.json({ courier: updateResult.courier });
  } catch (error) {
    console.error("Failed to update courier:", error);
    return NextResponse.json({ error: "تعذر تعديل حساب المندوب." }, { status: 500 });
  }
}
