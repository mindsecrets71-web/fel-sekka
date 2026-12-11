import assert from "node:assert/strict";
import test from "node:test";
import {
  getAreaPairFare,
  getAreaReferenceFare,
} from "../lib/area-reference-fares.ts";

test("uses the higher reference price for the selected areas", () => {
  assert.equal(getAreaReferenceFare(30, 80), 80);
  assert.equal(getAreaReferenceFare(120, 45), 120);
});

test("returns unavailable when either selected area has no reference price", () => {
  assert.equal(getAreaReferenceFare(null, 50), null);
  assert.equal(getAreaReferenceFare(50, null), null);
});

test("prefers an approved pair fare over area reference prices", () => {
  assert.equal(getAreaPairFare("62.50", 30, 50), 62.5);
  assert.equal(getAreaPairFare("62.50", null, null), 62.5);
});

test("falls back to the existing reference fare when no pair fare is approved", () => {
  assert.equal(getAreaPairFare(null, 30, 50), 50);
  assert.equal(getAreaPairFare(null, null, 50), null);
});
