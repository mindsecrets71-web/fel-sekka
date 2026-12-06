import assert from "node:assert/strict";
import test from "node:test";
import { canonicalizeAreaPair } from "../lib/area-fare-pairs.ts";

test("canonicalizes a distinct area pair regardless of selection order", () => {
  assert.deepEqual(canonicalizeAreaPair(8, 41), { lowerAreaId: 8, upperAreaId: 41 });
  assert.deepEqual(canonicalizeAreaPair(41, 8), { lowerAreaId: 8, upperAreaId: 41 });
});

test("allows explicit same-area pairs without creating a default fare", () => {
  assert.deepEqual(canonicalizeAreaPair(12, 12), { lowerAreaId: 12, upperAreaId: 12 });
});

test("rejects invalid area IDs", () => {
  assert.throws(() => canonicalizeAreaPair(0, 3), RangeError);
  assert.throws(() => canonicalizeAreaPair(2.5, 3), RangeError);
});
