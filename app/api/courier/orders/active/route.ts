import { NextResponse } from "next/server";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { getCourierActiveOrder } from "@/lib/courier-active-order";

export async function GET() {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    return NextResponse.json(
      { order: await getCourierActiveOrder(access.courier.id) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load courier active order:", error);
    return NextResponse.json({ error: "تعذر تحميل الطلب النشط." }, { status: 500 });
  }
}
