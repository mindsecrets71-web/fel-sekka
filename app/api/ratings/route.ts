import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { canSubmitOrderRating } from "@/lib/order-workflow";
import { prisma } from "@/lib/db";
import { isSameOriginRequest } from "@/lib/admin-auth";

const ratingSchema = z
  .object({
    orderId: z.string().uuid(),
    stars: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional(),
  })
  .strict();

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function POST(request: Request) {
  let email: string | null | undefined;

  try {
    const session = await auth();
    email = session?.user?.email;
  } catch (error) {
    console.error("Failed to authenticate rating request:", error);
    return NextResponse.json({ error: "تعذر التحقق من تسجيل الدخول." }, { status: 500 });
  }

  if (!email) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول لإرسال التقييم." }, { status: 401 });
  }
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "بيانات التقييم ليست بصيغة JSON صحيحة." }, { status: 400 });
  }

  const parsed = ratingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "أدخل تقييمًا من نجمة إلى خمس نجوم." },
      { status: 400 },
    );
  }

  try {
    const customer = await prisma.customer.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });
    if (!customer || !customer.isActive) {
      return NextResponse.json({ error: "حساب العميل غير متاح." }, { status: 403 });
    }

    const order = await prisma.order.findFirst({
      where: { id: parsed.data.orderId, customerId: customer.id },
      select: {
        id: true,
        courierId: true,
        status: { select: { code: true } },
        rating: { select: { id: true } },
      },
    });
    if (!order) {
      return NextResponse.json({ error: "الطلب غير موجود ضمن طلبات حسابك." }, { status: 404 });
    }
    if (order.status.code !== "delivered") {
      return NextResponse.json({ error: "يمكنك تقييم الطلب بعد توصيله فقط." }, { status: 409 });
    }
    if (!canSubmitOrderRating(order.status.code, Boolean(order.rating))) {
      return NextResponse.json({ error: "سبق أن أرسلت تقييمًا لهذا الطلب." }, { status: 409 });
    }

    try {
      const rating = await prisma.rating.create({
        data: {
          orderId: order.id,
          customerId: customer.id,
          courierId: order.courierId,
          stars: parsed.data.stars,
          comment: parsed.data.comment || null,
        },
        select: { stars: true, comment: true, createdAt: true },
      });

      return NextResponse.json(
        { rating: { ...rating, createdAt: rating.createdAt.toISOString() } },
        { status: 201 },
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return NextResponse.json({ error: "سبق أن أرسلت تقييمًا لهذا الطلب." }, { status: 409 });
      }
      throw error;
    }
  } catch (error) {
    console.error("Failed to save customer rating:", error);
    return NextResponse.json({ error: "تعذر حفظ التقييم." }, { status: 500 });
  }
}
