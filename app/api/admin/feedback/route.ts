import { connection, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { listAdminFeedback } from "@/lib/admin-feedback";

export async function GET() {
  await connection();

  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية مشاهدة الشكاوى والمقترحات." }, { status: 403 });
    }

    const feedback = await listAdminFeedback();

    return NextResponse.json(
      {
        feedback: feedback.map((entry) => ({
          ...entry,
          createdAt: entry.createdAt.toISOString(),
          repliedAt: entry.repliedAt?.toISOString() ?? null,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load admin feedback:", error);
    return NextResponse.json({ error: "تعذر تحميل الشكاوى والمقترحات." }, { status: 500 });
  }
}
