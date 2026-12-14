import { NextResponse } from "next/server";
import { getActiveCourierAccess } from "@/lib/courier-session";

export async function GET() {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    return NextResponse.json(
      { courier: access.courier },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load courier profile:", error);
    return NextResponse.json({ error: "تعذر تحميل بيانات المندوب." }, { status: 500 });
  }
}
