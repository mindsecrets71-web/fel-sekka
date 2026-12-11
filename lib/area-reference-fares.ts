export function getAreaReferenceFare(
  pickupAreaPriceEgp: number | null,
  dropoffAreaPriceEgp: number | null,
): number | null {
  if (pickupAreaPriceEgp === null || dropoffAreaPriceEgp === null) {
    return null;
  }

  return Math.max(pickupAreaPriceEgp, dropoffAreaPriceEgp);
}
