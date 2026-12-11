export function getAreaReferenceFare(
  pickupAreaPriceEgp: number | null,
  dropoffAreaPriceEgp: number | null,
): number | null {
  if (pickupAreaPriceEgp === null || dropoffAreaPriceEgp === null) {
    return null;
  }

  return Math.max(pickupAreaPriceEgp, dropoffAreaPriceEgp);
}

export function getAreaPairFare(
  approvedPairPriceEgp: string | null,
  pickupAreaPriceEgp: number | null,
  dropoffAreaPriceEgp: number | null,
): number | null {
  if (approvedPairPriceEgp !== null) {
    const price = Number(approvedPairPriceEgp);
    return Number.isFinite(price) ? price : null;
  }

  return getAreaReferenceFare(pickupAreaPriceEgp, dropoffAreaPriceEgp);
}
