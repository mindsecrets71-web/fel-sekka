import { prisma } from "@/lib/db";

export async function listManagedSuezAreas() {
  const governorate = await prisma.governorate.findUnique({
    where: { nameAr: "السويس" },
    select: { id: true },
  });
  if (!governorate) return null;

  return prisma.area.findMany({
    where: { governorateId: governorate.id },
    select: { id: true, nameAr: true, isActive: true, areaReferencePriceEgp: true },
    orderBy: [{ isActive: "desc" }, { nameAr: "asc" }],
  });
}
