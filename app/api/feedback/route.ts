import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { getActiveCustomerAccess } from "@/lib/customer-session";
import { prisma } from "@/lib/db";

const noStoreHeaders = { "Cache-Control": "no-store" };

const feedbackSchema = z
  .object({
    type: z.enum(["complaint", "suggestion"]),
    message: z.string().trim().min(5).max(2000),
  })
  .strict();

export async function GET() {
  try {
    const access = await getActiveCustomerAccess();
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status, headers: noStoreHeaders },
      );
    }

    const feedback = await prisma.feedback.findMany({
      where: { customerId: access.customer.id },
      select: {
        id: true,
        type: true,
        message: true,
        createdAt: true,
        adminReply: true,
        repliedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(
      {
        feedback: feedback.map((entry) => ({
          ...entry,
          createdAt: entry.createdAt.toISOString(),
          repliedAt: entry.repliedAt?.toISOString() ?? null,
        })),
      },
      { headers: noStoreHeaders },
    );
  } catch (error) {
    console.error("Failed to load customer feedback:", error);
    return NextResponse.json(
      { error: "تعذر تحميل رسائلك." },
      { status: 500, headers: noStoreHeaders },
    );
  }
}

export async function POST(request: Request) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const admin = await getCurrentAdmin();
    if (admin) {
      return NextResponse.json({ error: "هذا المسار مخصص لحسابات العملاء." }, { status: 403 });
    }

    const session = await auth();
    const email = session?.user?.email?.trim();
    if (!email) {
      return NextResponse.json({ error: "يرجى تسجيل الدخول لإرسال الشكوى أو المقترح." }, { status: 401 });
    }

    const customer = await prisma.customer.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });
    if (!customer?.isActive) {
      return NextResponse.json({ error: "حساب العميل غير متاح." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "البيانات ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = feedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "اختر نوع الرسالة واكتب نصًا من 5 إلى 2000 حرف." },
        { status: 400 },
      );
    }

    const feedback = await prisma.feedback.create({
      data: {
        customerId: customer.id,
        type: parsed.data.type,
        message: parsed.data.message,
      },
      select: { id: true, createdAt: true },
    });
    return NextResponse.json(
      { id: feedback.id, createdAt: feedback.createdAt.toISOString() },
      { status: 201 },
    );
  } catch (error) {
    console.error("Failed to submit customer feedback:", error);
    return NextResponse.json({ error: "تعذر إرسال الرسالة. حاول مرة أخرى." }, { status: 500 });
  }
}
