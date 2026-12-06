import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

const replySchema = z.object({ adminReply: z.string().trim().min(1).max(2000) }).strict();

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/admin/feedback/[feedbackId]">,
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية الرد على الرسائل." }, { status: 403 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { feedbackId } = await context.params;
    if (!z.string().uuid().safeParse(feedbackId).success) {
      return NextResponse.json({ error: "رقم الرسالة غير صالح." }, { status: 400 });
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
    const result = await prisma.feedback.updateMany({
      where: { id: feedbackId },
      data: {
        adminReply: parsed.data.adminReply,
        repliedByAdminId: admin.id,
        repliedAt,
      },
    });
    if (result.count !== 1) {
      return NextResponse.json({ error: "الرسالة غير موجودة." }, { status: 404 });
    }

    return NextResponse.json({ adminReply: parsed.data.adminReply, repliedAt: repliedAt.toISOString() });
  } catch (error) {
    console.error("Failed to reply to customer feedback:", error);
    return NextResponse.json({ error: "تعذر حفظ الرد." }, { status: 500 });
  }
}
