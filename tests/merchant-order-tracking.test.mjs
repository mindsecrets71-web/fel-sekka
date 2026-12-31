import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMerchantOrderTrackingWhere,
  getMerchantOrderTrackingPhase,
} from "../lib/merchant-order-tracking.ts";

test("merchant tracking follows assignment, pickup, and delivery states", () => {
  assert.equal(getMerchantOrderTrackingPhase("waiting_assignment"), "new");
  assert.equal(getMerchantOrderTrackingPhase("assigned"), "assigned");
  assert.equal(getMerchantOrderTrackingPhase("picked_up"), "picked_up");
  assert.equal(getMerchantOrderTrackingPhase("delivered"), "delivered");
});

test("merchant tracking reports failed and cancelled orders separately", () => {
  assert.equal(getMerchantOrderTrackingPhase("awaiting_customer"), "not_delivered");
  assert.equal(getMerchantOrderTrackingPhase("failed"), "not_delivered");
  assert.equal(getMerchantOrderTrackingPhase("cancelled"), "cancelled");
});

test("merchant tracking query scopes an order number to its merchant", () => {
  assert.deepEqual(
    buildMerchantOrderTrackingWhere("merchant-a", "ORD-2026-1234"),
    { merchantId: "merchant-a", orderNumber: "ORD-2026-1234" },
  );
});
