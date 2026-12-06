import { isRoadRoutingConfigured } from "@/lib/road-routing";
import { prisma } from "@/lib/db";

export async function listAdminAreas() {
  const areas = await prisma.area.findMany({
    where: {
      isActive: true,
      governorate: { nameAr: "السويس", isActive: true },
    },
    select: {
      id: true,
      nameAr: true,
      areaReferencePriceEgp: true,
      latitude: true,
      longitude: true,
      coordinateStatus: true,
      coordinateSource: true,
      coordinatesSubmittedAt: true,
      coordinatesReviewedAt: true,
    },
    orderBy: { nameAr: "asc" },
  });

  return {
    routingConfigured: isRoadRoutingConfigured(),
    areas: areas.map((area) => ({
      ...area,
      latitude: area.latitude === null ? null : Number(area.latitude),
      longitude: area.longitude === null ? null : Number(area.longitude),
      coordinatesSubmittedAt: area.coordinatesSubmittedAt?.toISOString() ?? null,
      coordinatesReviewedAt: area.coordinatesReviewedAt?.toISOString() ?? null,
    })),
  };
}
