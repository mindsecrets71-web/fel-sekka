import { AreaFareRevisionStatus } from "@prisma/client";
import { canonicalizeAreaPair, getCurrentApprovedPairPrice } from "@/lib/area-fare-pairs";
import { getAreaPairFare } from "@/lib/area-reference-fares";
import { prisma } from "@/lib/db";

export type PricingRoute = {
  from: string;
  to: string;
  price: number;
  isActive: boolean;
};

const MAX_SEARCH_RESULTS = 100;

export async function getPricingData(search: string) {
  const governorate = await prisma.governorate.findUnique({
    where: { nameAr: "السويس" },
    select: { id: true, isActive: true },
  });

  if (!governorate?.isActive) {
    throw new Error("محافظة السويس غير متاحة لعرض الأسعار.");
  }

  const areas = await prisma.area.findMany({
    where: { governorateId: governorate.id },
    select: {
      id: true,
      nameAr: true,
      isActive: true,
      areaReferencePriceEgp: true,
    },
    orderBy: { nameAr: "asc" },
  });

  const areaIds = areas.map((area) => area.id);
  const pairFares = areaIds.length === 0
    ? []
    : await prisma.areaFare.findMany({
        where: {
          lowerAreaId: { in: areaIds },
          upperAreaId: { in: areaIds },
          currentPriceEgp: { not: null },
        },
        select: {
          lowerAreaId: true,
          upperAreaId: true,
          currentPriceEgp: true,
          revisions: {
            where: { status: AreaFareRevisionStatus.APPROVED },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { priceEgp: true },
          },
        },
      });
  const approvedPairPrices = new Map<string, string>();
  for (const fare of pairFares) {
    const price = getCurrentApprovedPairPrice(
      fare.currentPriceEgp?.toFixed(2) ?? null,
      fare.revisions[0]?.priceEgp.toFixed(2) ?? null,
    );
    if (price !== null) {
      approvedPairPrices.set(`${fare.lowerAreaId}:${fare.upperAreaId}`, price);
    }
  }

  const query = search.trim().toLocaleLowerCase("ar");
  const allRoutes: PricingRoute[] = [];

  for (const from of areas) {
    for (const to of areas) {
      const pair = canonicalizeAreaPair(from.id, to.id);
      const approvedPairPrice = approvedPairPrices.get(
        `${pair.lowerAreaId}:${pair.upperAreaId}`,
      ) ?? null;
      const price = getAreaPairFare(
        approvedPairPrice,
        from.areaReferencePriceEgp,
        to.areaReferencePriceEgp,
      );
      if (price === null) continue;

      allRoutes.push({
        from: from.nameAr,
        to: to.nameAr,
        price,
        isActive: from.isActive && to.isActive,
      });
    }
  }

  const matchingRoutes = query
    ? allRoutes.filter((route) =>
        `${route.from} ${route.to}`.toLocaleLowerCase("ar").includes(query),
      )
    : [];

  return {
    routes: matchingRoutes.slice(0, MAX_SEARCH_RESULTS),
    totalRouteCount: allRoutes.length,
    matchingRouteCount: matchingRoutes.length,
  };
}
