import { AreaFareRevisionStatus, Prisma } from "@prisma/client";
import {
  canonicalizeAreaPair,
  getCurrentApprovedPairPrice,
} from "@/lib/area-fare-pairs";

type AreaFareReader = Pick<Prisma.TransactionClient, "areaFare">;

export async function getApprovedAreaFare(
  reader: AreaFareReader,
  firstAreaId: number,
  secondAreaId: number,
) {
  const pair = canonicalizeAreaPair(firstAreaId, secondAreaId);
  const fare = await reader.areaFare.findUnique({
    where: { lowerAreaId_upperAreaId: pair },
    select: {
      currentPriceEgp: true,
      revisions: {
        where: { status: AreaFareRevisionStatus.APPROVED },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { priceEgp: true },
      },
    },
  });

  return getCurrentApprovedPairPrice(
    fare?.currentPriceEgp?.toFixed(2) ?? null,
    fare?.revisions[0]?.priceEgp.toFixed(2) ?? null,
  );
}
