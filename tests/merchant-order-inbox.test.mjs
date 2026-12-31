import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMerchantOrderInboxWhere,
  getCairoDayStart,
} from "../lib/merchant-order-inbox.ts";

test("merchant inbox always scopes orders to the requested merchant", () => {
  const where = buildMerchantOrderInboxWhere("merchant-a", "all", "");

  assert.equal(where.merchantId, "merchant-a");
});

test("merchant inbox combines status and search with its merchant scope", () => {
  const where = buildMerchantOrderInboxWhere("merchant-a", "delivered", "ORD-1");

  assert.equal(where.merchantId, "merchant-a");
  assert.deepEqual(where.status, {
    is: { code: { in: ["delivered"] } },
  });
  assert.equal(where.OR.length, 4);
});

test("merchant inbox groups pickup and transit statuses as in transit", () => {
  const where = buildMerchantOrderInboxWhere("merchant-a", "in_transit", "");

  assert.deepEqual(where.status, {
    is: { code: { in: ["picked_up", "in_transit", "delivering"] } },
  });
});

test("merchant inbox combines all active statuses for the in-progress filter", () => {
  const where = buildMerchantOrderInboxWhere("merchant-a", "in_progress", "");

  assert.equal(where.merchantId, "merchant-a");
  assert.ok(where.status.is.code.in.includes("picked_up"));
  assert.ok(where.status.is.code.in.includes("awaiting_customer"));
});

test("merchant daily statistics use Cairo's local midnight", () => {
  assert.equal(
    getCairoDayStart(new Date("2026-12-31T12:00:00.000Z")).toISOString(),
    "2026-12-30T22:00:00.000Z",
  );
  assert.equal(
    getCairoDayStart(new Date("2026-07-01T12:00:00.000Z")).toISOString(),
    "2026-06-30T21:00:00.000Z",
  );
});
