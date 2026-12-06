export type CanonicalAreaPair = {
  lowerAreaId: number;
  upperAreaId: number;
};

export function getCurrentApprovedPairPrice(
  currentPriceEgp: string | null,
  approvedPriceEgp: string | null,
) {
  if (
    currentPriceEgp === null ||
    approvedPriceEgp === null ||
    currentPriceEgp !== approvedPriceEgp
  ) {
    return null;
  }

  return approvedPriceEgp;
}

export function canonicalizeAreaPair(
  firstAreaId: number,
  secondAreaId: number,
): CanonicalAreaPair {
  if (
    !Number.isInteger(firstAreaId) ||
    firstAreaId < 1 ||
    !Number.isInteger(secondAreaId) ||
    secondAreaId < 1
  ) {
    throw new RangeError("Area IDs must be positive integers.");
  }

  return firstAreaId <= secondAreaId
    ? { lowerAreaId: firstAreaId, upperAreaId: secondAreaId }
    : { lowerAreaId: secondAreaId, upperAreaId: firstAreaId };
}

export async function lookupApprovedPairFare(
  firstAreaId: number,
  secondAreaId: number,
  readCurrentApprovedPrice: (
    pair: CanonicalAreaPair,
  ) => Promise<string | null>,
) {
  const pair = canonicalizeAreaPair(firstAreaId, secondAreaId);
  return readCurrentApprovedPrice(pair);
}
