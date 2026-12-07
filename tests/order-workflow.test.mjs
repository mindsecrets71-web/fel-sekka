import assert from "node:assert/strict";
import test from "node:test";
import {
  canAdvanceOrderStatus,
  canSubmitOrderRating,
  CUSTOMER_ORDER_STATUS_STEPS,
  getCustomerOrderStageIndex,
  getCustomerOrderStatusLabel,
  ORDER_STATUS_STEPS,
} from "../lib/order-workflow.ts";

test("supports the full lifecycle and permits one rating only after delivery", () => {
  let currentStatus = "received";
  let alreadyRated = false;

  assert.equal(canSubmitOrderRating(currentStatus, alreadyRated), false);
  assert.equal(canAdvanceOrderStatus(currentStatus, "waiting_courier"), true);

  currentStatus = "waiting_courier";
  assert.equal(canAdvanceOrderStatus(currentStatus, "courier_assigned"), true);
  currentStatus = "courier_assigned";

  for (const step of ORDER_STATUS_STEPS.slice(3)) {
    const currentIndex = ORDER_STATUS_STEPS.findIndex(({ code }) => code === currentStatus);
    const nextStep = ORDER_STATUS_STEPS[currentIndex + 1];
    assert.equal(step.code, nextStep.code);
    assert.equal(canAdvanceOrderStatus(currentStatus, step.code), true);
    currentStatus = step.code;
  }

  assert.equal(canSubmitOrderRating(currentStatus, alreadyRated), true);
  alreadyRated = true;
  assert.equal(canSubmitOrderRating(currentStatus, alreadyRated), false);
});

test("allows sequential transitions without a courier and rejects skipped or reversed transitions", () => {
  assert.equal(canAdvanceOrderStatus("received", "courier_assigned"), false);
  assert.equal(canAdvanceOrderStatus("in_transit", "picked_up"), false);
  assert.equal(canAdvanceOrderStatus("delivered", "in_transit"), false);
  assert.equal(canAdvanceOrderStatus("waiting_courier", "courier_assigned"), true);
});

test("maps legacy in-progress statuses without rewriting stored history", () => {
  assert.equal(canAdvanceOrderStatus("reviewing", "courier_assigned"), true);
  assert.equal(canAdvanceOrderStatus("delivering", "delivered"), true);
  assert.equal(canAdvanceOrderStatus("reviewing", "in_transit"), false);
});

test("shows five customer stages and folds courier assignment into waiting for pickup", () => {
  assert.deepEqual(
    CUSTOMER_ORDER_STATUS_STEPS.map(({ code }) => code),
    ["received", "waiting_courier", "picked_up", "in_transit", "delivered"],
  );
  assert.equal(getCustomerOrderStageIndex("courier_assigned"), 1);
  assert.equal(
    getCustomerOrderStatusLabel("courier_assigned"),
    "سيقوم مندوب الشحن بالاتصال بك خلال دقائق",
  );
  assert.equal(getCustomerOrderStageIndex("picked_up"), 2);
  assert.equal(getCustomerOrderStageIndex("reviewing"), 1);
  assert.equal(getCustomerOrderStageIndex("delivering"), 3);
  assert.equal(getCustomerOrderStageIndex("cancelled"), -1);
});

test("uses customer-facing labels for every admin workflow state", () => {
  for (const step of ORDER_STATUS_STEPS) {
    assert.equal(step.label, getCustomerOrderStatusLabel(step.code));
  }
});
