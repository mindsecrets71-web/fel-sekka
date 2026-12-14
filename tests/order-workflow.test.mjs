import assert from "node:assert/strict";
import test from "node:test";
import {
  canAdvanceOrderStatus,
  canCancelCustomerOrder,
  canSubmitOrderRating,
  CUSTOMER_ORDER_STATUS_STEPS,
  getCustomerOrderStageIndex,
  getCustomerOrderStatusLabel,
  isFinalCustomerOrderStatus,
  ORDER_STATUS_STEPS,
} from "../lib/order-workflow.ts";

test("recognizes terminal statuses and the database final-status flag", () => {
  assert.equal(isFinalCustomerOrderStatus("delivered"), true);
  assert.equal(isFinalCustomerOrderStatus("failed"), true);
  assert.equal(isFinalCustomerOrderStatus("cancelled"), true);
  assert.equal(isFinalCustomerOrderStatus("rejected"), true);
  assert.equal(isFinalCustomerOrderStatus("received"), false);
  assert.equal(isFinalCustomerOrderStatus("custom_final", true), true);
});

test("allows cancellation only before pickup begins", () => {
  assert.equal(canCancelCustomerOrder("received"), true);
  assert.equal(canCancelCustomerOrder("waiting_assignment"), true);
  assert.equal(canCancelCustomerOrder("reviewing"), true);
  assert.equal(canCancelCustomerOrder("picking_up"), false);
  assert.equal(canCancelCustomerOrder("picked_up"), false);
  assert.equal(canCancelCustomerOrder("shipped"), false);
  assert.equal(canCancelCustomerOrder("delivered"), false);
  assert.equal(canCancelCustomerOrder("cancelled"), false);
});

test("supports the four customer-facing states and permits one rating after delivery", () => {
  const lifecycle = ORDER_STATUS_STEPS.map(({ code }) => code);
  let alreadyRated = false;

  assert.deepEqual(lifecycle, ["received", "picking_up", "picked_up", "delivered"]);
  assert.equal(canSubmitOrderRating(lifecycle[0], alreadyRated), false);

  for (let index = 0; index < lifecycle.length - 1; index += 1) {
    assert.equal(canAdvanceOrderStatus(lifecycle[index], lifecycle[index + 1]), true);
  }

  assert.equal(canSubmitOrderRating(lifecycle.at(-1), alreadyRated), true);
  alreadyRated = true;
  assert.equal(canSubmitOrderRating(lifecycle.at(-1), alreadyRated), false);
});

test("allows only sequential transitions and rejects skipped or reversed transitions", () => {
  assert.equal(canAdvanceOrderStatus("received", "picked_up"), false);
  assert.equal(canAdvanceOrderStatus("picking_up", "delivered"), false);
  assert.equal(canAdvanceOrderStatus("delivered", "picked_up"), false);
  assert.equal(canAdvanceOrderStatus("received", "picking_up"), true);
});

test("maps legacy in-progress statuses without rewriting stored history", () => {
  assert.equal(canAdvanceOrderStatus("reviewing", "picked_up"), true);
  assert.equal(canAdvanceOrderStatus("delivering", "delivered"), true);
  assert.equal(canAdvanceOrderStatus("reviewing", "delivered"), false);
});

test("shows four customer stages and maps legacy statuses into them", () => {
  assert.deepEqual(
    CUSTOMER_ORDER_STATUS_STEPS.map(({ code }) => code),
    ["received", "picking_up", "picked_up", "delivered"],
  );
  assert.equal(getCustomerOrderStageIndex("waiting_courier"), 1);
  assert.equal(getCustomerOrderStageIndex("courier_assigned"), 1);
  assert.equal(
    getCustomerOrderStatusLabel("courier_assigned"),
    "جاري الاستلام",
  );
  assert.equal(getCustomerOrderStageIndex("picked_up"), 2);
  assert.equal(getCustomerOrderStageIndex("in_transit"), 2);
  assert.equal(getCustomerOrderStageIndex("reviewing"), 1);
  assert.equal(getCustomerOrderStageIndex("delivering"), 2);
  assert.equal(getCustomerOrderStageIndex("cancelled"), -1);
});

test("uses customer-facing labels for every admin workflow state", () => {
  for (const step of ORDER_STATUS_STEPS) {
    assert.equal(step.label, getCustomerOrderStatusLabel(step.code));
  }
});

test("maps dispatch statuses for customer progress and cancellation", () => {
  assert.equal(getCustomerOrderStageIndex("waiting_assignment"), 0);
  assert.equal(getCustomerOrderStageIndex("assigned"), 1);
  assert.equal(getCustomerOrderStatusLabel("waiting_assignment"), "جاري البحث عن مندوب...");
  assert.equal(
    getCustomerOrderStatusLabel("assigned"),
    "تم تعيين مندوب، في انتظار تأكيده",
  );
  assert.equal(
    getCustomerOrderStatusLabel("awaiting_customer"),
    "لم يتم التوصيل - في انتظار ردك",
  );
  assert.equal(getCustomerOrderStatusLabel("delivered"), "تم التوصيل");
  assert.equal(getCustomerOrderStatusLabel("failed"), "لم يتم التوصيل");
  assert.equal(canAdvanceOrderStatus("assigned", "picked_up"), true);
  assert.equal(canAdvanceOrderStatus("waiting_assignment", "picking_up"), false);
});
