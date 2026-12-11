import { getAreaReferenceFare } from "@/lib/area-reference-fares";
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
    where: {
      governorateId: governorate.id,
      areaReferencePriceEgp: { not: null },
    },
    select: {
      nameAr: true,
      isActive: true,
      areaReferencePriceEgp: true,
    },
    orderBy: { nameAr: "asc" },
  });
  const pricedAreas = areas.filter(
    (area): area is typeof area & { areaReferencePriceEgp: number } =>
      area.areaReferencePriceEgp !== null,
  );
  const query = search.trim().toLocaleLowerCase("ar");
  const totalRouteCount = pricedAreas.length * pricedAreas.length;
  const routes: PricingRoute[] = [];
  let matchingRouteCount = 0;

  if (!query) {
    return { routes, totalRouteCount, matchingRouteCount };
  }

  for (const from of pricedAreas) {
    for (const to of pricedAreas) {
      if (
        !from.nameAr.toLocaleLowerCase("ar").includes(query) &&
        !to.nameAr.toLocaleLowerCase("ar").includes(query)
      ) {
        continue;
      }

      const price = getAreaReferenceFare(
        from.areaReferencePriceEgp,
        to.areaReferencePriceEgp,
      );
      if (price === null) continue;

      matchingRouteCount += 1;
      if (routes.length < MAX_SEARCH_RESULTS) {
        routes.push({
          from: from.nameAr,
          to: to.nameAr,
          price,
          isActive: from.isActive && to.isActive,
        });
      }
    }
  }

  return { routes, totalRouteCount, matchingRouteCount };
}
