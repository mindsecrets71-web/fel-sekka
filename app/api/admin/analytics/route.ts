import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getAdminAnalytics } from "@/lib/admin-analytics";

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية عرض الإحصائيات." }, { status: 403 });
    }

    const analytics = await getAdminAnalytics();
    return NextResponse.json(analytics, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Failed to load admin analytics:", error);
    return NextResponse.json({ error: "تعذر تحميل الإحصائيات." }, { status: 500 });
  }
}
