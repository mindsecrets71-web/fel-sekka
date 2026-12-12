import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const governorateName = searchParams.get("governorate");

  if (!governorateName) {
    return NextResponse.json(
      { error: "اسم المحافظة مطلوب." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const governorate = await prisma.governorate.findUnique({
      where: { nameAr: governorateName },
      select: { id: true, isActive: true },
    });

    if (!governorate?.isActive) {
      return NextResponse.json([], {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const areas = await prisma.area.findMany({
      where: {
        governorateId: governorate.id,
        isActive: true,
        governorate: { isActive: true },
      },
      select: { id: true, nameAr: true },
      orderBy: { nameAr: "asc" },
    });

    return NextResponse.json(areas, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Failed to fetch areas:", error);
    return NextResponse.json(
      { error: "تعذر تحميل المناطق." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
