import { connection, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { listAdminAreas } from "@/lib/admin-areas";

export async function GET() {
  await connection();

  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة المناطق." }, { status: 403 });
    }

    return NextResponse.json(await listAdminAreas(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Failed to load admin area coordinates:", error);
    return NextResponse.json({ error: "تعذر تحميل بيانات المناطق." }, { status: 500 });
  }
}
