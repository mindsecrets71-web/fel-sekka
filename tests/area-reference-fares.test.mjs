import assert from "node:assert/strict";
import test from "node:test";
import { getAreaReferenceFare } from "../lib/area-reference-fares.ts";

test("uses the higher reference price for the selected areas", () => {
  assert.equal(getAreaReferenceFare(30, 80), 80);
  assert.equal(getAreaReferenceFare(120, 45), 120);
});

test("returns unavailable when either selected area has no reference price", () => {
  assert.equal(getAreaReferenceFare(null, 50), null);
  assert.equal(getAreaReferenceFare(50, null), null);
});
