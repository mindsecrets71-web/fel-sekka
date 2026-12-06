import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/governorates/[governorateId]/areas">,
) {
  const { governorateId: rawGovernorateId } = await context.params;
  const governorateId = Number(rawGovernorateId);

  if (!Number.isInteger(governorateId) || governorateId < 1) {
    return NextResponse.json({ error: "رقم المحافظة غير صالح" }, { status: 400 });
  }

  try {
    const areas = await prisma.area.findMany({
      where: {
        governorateId,
        isActive: true,
        governorate: { isActive: true },
      },
      select: { id: true, nameAr: true },
      orderBy: { id: "asc" },
    });

    return NextResponse.json(areas);
  } catch (error) {
    console.error("Failed to fetch governorate areas:", error);
    return NextResponse.json({ error: "فشل جلب المناطق" }, { status: 500 });
  }
}
