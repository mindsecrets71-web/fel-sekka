import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const governorates = await prisma.governorate.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' }
    });
    return NextResponse.json(governorates);
  } catch (error) {
    console.error("Failed to fetch governorates:", error);
    return NextResponse.json({ error: "فشل جلب المحافظات" }, { status: 500 });
  }
}