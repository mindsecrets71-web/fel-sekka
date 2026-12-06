import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const governorateName = searchParams.get("governorate");

  if (!governorateName) {
    return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
  }

  const gov = await prisma.governorate.findUnique({
    where: { nameAr: governorateName },
    select: { id: true, isActive: true },
  });

  if (!gov?.isActive) {
    return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
  }

  const areas = await prisma.area.findMany({
    where: { governorateId: gov.id, isActive: true },
    select: { id: true, nameAr: true, areaReferencePriceEgp: true },
    orderBy: { nameAr: "asc" },
  });

  return NextResponse.json(areas, { headers: { "Cache-Control": "no-store" } });
}