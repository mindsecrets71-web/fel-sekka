import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveCustomerAccess } from "@/lib/customer-session";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ orderId: string }> };

const ratingSchema = z
  .object({
    stars: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional(),
  })
  .strict();

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const access = await getActiveCustomerAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { orderId } = await context.params;
    const parsedId = z.string().uuid().safeParse(orderId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "رقم الطلب غير صالح." }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "بيانات التقييم ليست بصيغة JSON صحيحة." },
        { status: 400 },
      );
    }

    const parsed = ratingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "أدخل تقييمًا من نجمة إلى خمس نجوم." },
        { status: 400 },
      );
    }

    const order = await prisma.order.findFirst({
      where: { id: parsedId.data, customerId: access.customer.id },
      select: {
        id: true,
        courierId: true,
        status: { select: { code: true } },
        rating: { select: { id: true } },
      },
    });
    if (!order) {
      return NextResponse.json(
        { error: "الطلب غير موجود ضمن طلبات حسابك." },
        { status: 404 },
      );
    }
    if (order.status.code !== "delivered") {
      return NextResponse.json(
        { error: "يمكنك تقييم الطلب بعد توصيله فقط." },
        { status: 409 },
      );
    }
    if (!order.courierId) {
      return NextResponse.json(
        { error: "لا يمكن ربط التقييم بمندوب هذا الطلب." },
        { status: 409 },
      );
    }
    if (order.rating) {
      return NextResponse.json(
        { error: "سبق أن أرسلت تقييمًا لهذا الطلب." },
        { status: 409 },
      );
    }

    try {
      const rating = await prisma.rating.create({
        data: {
          orderId: order.id,
          customerId: access.customer.id,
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
        return NextResponse.json(
          { error: "سبق أن أرسلت تقييمًا لهذا الطلب." },
          { status: 409 },
        );
      }
      throw error;
    }
  } catch (error) {
    console.error("Failed to save customer order rating:", error);
    return NextResponse.json({ error: "تعذر حفظ التقييم." }, { status: 500 });
  }
}
