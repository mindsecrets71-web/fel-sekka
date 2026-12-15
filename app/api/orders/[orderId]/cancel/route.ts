import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveCustomerAccess } from "@/lib/customer-session";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { cancelCustomerOrder } from "@/lib/customer-order-cancellation";

type RouteContext = { params: Promise<{ orderId: string }> };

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

    const result = await cancelCustomerOrder(parsedId.data, access.customer.id);
    if (result.kind === "not-found") {
      return NextResponse.json(
        { error: "الطلب غير موجود ضمن طلبات حسابك." },
        { status: 404 },
      );
    }
    if (result.kind === "not-cancellable") {
      return NextResponse.json(
        { error: "الطلب اتسند لمندوب، مش ممكن الإلغاء" },
        { status: 409 },
      );
    }
    if (result.kind === "not-configured") {
      return NextResponse.json(
        { error: "حالة إلغاء الطلب غير مهيأة." },
        { status: 503 },
      );
    }

    return NextResponse.json({ status: result.status });
  } catch (error) {
    console.error("Failed to cancel customer order:", error);
    return NextResponse.json({ error: "تعذر إلغاء الطلب." }, { status: 500 });
  }
}
