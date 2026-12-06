import assert from "node:assert/strict";
import test from "node:test";
import {
  getCurrentApprovedPairPrice,
  lookupApprovedPairFare,
} from "../lib/area-fare-pairs.ts";

test("uses one canonical pair for fares regardless of selected direction", async () => {
  const queriedPairs = [];
  const readCurrentApprovedPrice = async (pair) => {
    queriedPairs.push(pair);
    return "24.50";
  };

  assert.equal(
    await lookupApprovedPairFare(61, 4, readCurrentApprovedPrice),
    "24.50",
  );
  assert.equal(
    await lookupApprovedPairFare(4, 61, readCurrentApprovedPrice),
    "24.50",
  );
  assert.deepEqual(queriedPairs, [
    { lowerAreaId: 4, upperAreaId: 61 },
    { lowerAreaId: 4, upperAreaId: 61 },
  ]);
});

test("returns unavailable when the canonical pair has no approved price", async () => {
  const result = await lookupApprovedPairFare(2, 8, async () => null);
  assert.equal(result, null);
});

test("uses a fare only when the current price matches an approved revision", () => {
  assert.equal(getCurrentApprovedPairPrice("70.00", "70.00"), "70.00");
  assert.equal(getCurrentApprovedPairPrice("75.00", "70.00"), null);
  assert.equal(getCurrentApprovedPairPrice("70.00", null), null);
  assert.equal(getCurrentApprovedPairPrice(null, "70.00"), null);
});
