import { connection, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  await connection();

  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "ليس لديك صلاحية إدارة الطلبات." }, { status: 403 });
    }

    const source = new URL(request.url).searchParams.get("source");
    if (source !== null && source !== "merchants" && source !== "customers") {
      return NextResponse.json({ error: "مصدر الطلبات المحدد غير صالح." }, { status: 400 });
    }

    const orders = await prisma.order.findMany({
      where:
        source === "merchants"
          ? { merchantId: { not: null } }
          : source === "customers"
            ? { merchantId: null }
            : undefined,
      select: {
        id: true,
        orderNumber: true,
        createdAt: true,
        details: true,
        pickupGovernorateName: true,
        pickupAreaName: true,
        pickupAddress: true,
        pickupLat: true,
        pickupLng: true,
        pickupSource: true,
        dropoffGovernorateName: true,
        dropoffAreaName: true,
        dropoffAddress: true,
        dropoffLat: true,
        dropoffLng: true,
        dropoffSource: true,
        merchantId: true,
        customerPhone: true,
        merchant: { select: { id: true, name: true, phone: true } },
        customer: { select: { fullName: true, email: true, phone: true } },
        status: { select: { code: true, nameAr: true } },
        rating: {
          select: {
            stars: true,
            comment: true,
            adminReply: true,
            repliedAt: true,
            repliedByAdmin: { select: { email: true } },
          },
        },
        courierId: true,
        courier: { select: { fullName: true, phone: true } },
        history: {
          select: {
            createdAt: true,
            note: true,
            status: { select: { code: true, nameAr: true } },
            admin: { select: { email: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(
      {
        orders: orders.map((order) => ({
          ...order,
          createdAt: order.createdAt.toISOString(),
          rating: order.rating
            ? {
                stars: order.rating.stars,
                comment: order.rating.comment,
                adminReply: order.rating.adminReply,
                repliedAt: order.rating.repliedAt?.toISOString() ?? null,
                admin: order.rating.repliedByAdmin,
              }
            : null,
          pickupLat: order.pickupLat === null ? null : Number(order.pickupLat),
          pickupLng: order.pickupLng === null ? null : Number(order.pickupLng),
          dropoffLat: order.dropoffLat === null ? null : Number(order.dropoffLat),
          dropoffLng: order.dropoffLng === null ? null : Number(order.dropoffLng),
          history: order.history.map((entry) => ({
            ...entry,
            createdAt: entry.createdAt.toISOString(),
          })),
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load admin orders:", error);
    return NextResponse.json({ error: "تعذر تحميل الطلبات." }, { status: 500 });
  }
}
