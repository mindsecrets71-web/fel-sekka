import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

const replySchema = z.object({ adminReply: z.string().trim().min(1).max(2000) }).strict();

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/admin/orders/[orderId]/rating">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية الرد على التقييمات." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { orderId } = await context.params;
    if (!z.string().uuid().safeParse(orderId).success) {
      return NextResponse.json({ error: "رقم الطلب غير صالح." }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "بيانات الرد ليست بصيغة JSON صحيحة." }, { status: 400 });
    }
    const parsed = replySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "اكتب ردًا من 1 إلى 2000 حرف." }, { status: 400 });
    }

    const repliedAt = new Date();
    const result = await prisma.rating.updateMany({
      where: { orderId },
      data: {
        adminReply: parsed.data.adminReply,
        repliedByAdminId: admin.id,
        repliedAt,
      },
    });
    if (result.count !== 1) {
      return NextResponse.json({ error: "لا يوجد تقييم لهذا الطلب." }, { status: 404 });
    }

    return NextResponse.json({
      adminReply: parsed.data.adminReply,
      repliedAt: repliedAt.toISOString(),
      admin: { email: admin.email },
    });
  } catch (error) {
    console.error("Failed to reply to customer rating:", error);
    return NextResponse.json({ error: "تعذر حفظ الرد." }, { status: 500 });
  }
}
