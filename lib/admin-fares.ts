import { prisma } from "@/lib/db";

export async function listAdminFares() {
  const governorate = await prisma.governorate.findUnique({
    where: { nameAr: "السويس" },
    select: { id: true, isActive: true },
  });
  if (!governorate?.isActive) return { areas: [], referenceAreas: [], fares: [] };

  const [areas, referenceAreas] = await Promise.all([
    prisma.area.findMany({
      where: { isActive: true, governorateId: governorate.id },
      select: { id: true, nameAr: true },
      orderBy: { nameAr: "asc" },
    }),
    prisma.area.findMany({
      where: { governorateId: governorate.id, areaReferencePriceEgp: { not: null } },
      select: { id: true, nameAr: true, isActive: true, areaReferencePriceEgp: true },
      orderBy: { nameAr: "asc" },
    }),
  ]);
  const serializedReferenceAreas = referenceAreas.flatMap((area) =>
    area.areaReferencePriceEgp === null ? [] : [{ ...area, areaReferencePriceEgp: area.areaReferencePriceEgp }],
  );
  const areaIds = areas.map((area) => area.id);
  if (areaIds.length === 0) return { areas, referenceAreas: serializedReferenceAreas, fares: [] };

  const fares = await prisma.areaFare.findMany({
    where: {
      lowerAreaId: { in: areaIds },
      upperAreaId: { in: areaIds },
    },
    include: {
      lowerArea: { select: { id: true, nameAr: true } },
      upperArea: { select: { id: true, nameAr: true } },
      revisions: {
        orderBy: { createdAt: "desc" },
        include: {
          proposedBy: { select: { email: true } },
          reviewedBy: { select: { email: true } },
        },
      },
    },
    orderBy: [{ lowerArea: { nameAr: "asc" } }, { upperArea: { nameAr: "asc" } }],
  });

  return {
    areas,
    referenceAreas: serializedReferenceAreas,
    fares: fares.map((fare) => ({
      ...fare,
      currentPriceEgp: fare.currentPriceEgp?.toFixed(2) ?? null,
      revisions: fare.revisions.map((revision) => ({
        ...revision,
        priceEgp: revision.priceEgp.toFixed(2),
        createdAt: revision.createdAt.toISOString(),
        reviewedAt: revision.reviewedAt?.toISOString() ?? null,
      })),
    })),
  };
}
