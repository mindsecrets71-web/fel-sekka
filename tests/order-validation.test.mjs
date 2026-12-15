import assert from "node:assert/strict";
import test from "node:test";
import { createOrderSchema, isValidCustomerPhone } from "../lib/order-validation.ts";

const baseOrder = {
  pickupAreaId: 1,
  pickupDetails: "",
  pickupLat: null,
  pickupLng: null,
  dropoffAreaId: 2,
  dropoffDetails: "",
  dropoffLat: null,
  dropoffLng: null,
  orderDetails: "",
};

test("accepts manually selected active-area IDs without GPS", () => {
  assert.equal(createOrderSchema.safeParse(baseOrder).success, true);
});

test("validates the customer's Egyptian phone before a new order is accepted", () => {
  assert.equal(isValidCustomerPhone("01012345678"), true);
  assert.equal(isValidCustomerPhone(" 01012345678 "), true);
  assert.equal(isValidCustomerPhone(null), false);
  assert.equal(isValidCustomerPhone("0101234567"), false);
  assert.equal(isValidCustomerPhone("01212345678"), true);
  assert.equal(isValidCustomerPhone("009661012345678"), false);
});

test("accepts GPS coordinates together with selected areas for both endpoints", () => {
  const gpsOrder = {
    ...baseOrder,
    pickupLat: 0,
    pickupLng: 0,
    dropoffLat: 29.9,
    dropoffLng: 32.5,
  };
  assert.equal(createOrderSchema.safeParse(gpsOrder).success, true);
});

test("accepts the pickupLatitude and pickupLongitude API aliases", () => {
  assert.equal(
    createOrderSchema.safeParse({
      pickupAreaId: 1,
      pickupDetails: "",
      pickupLatitude: 29.9,
      pickupLongitude: 32.5,
      dropoffAreaId: 2,
      dropoffDetails: "",
      dropoffLat: null,
      dropoffLng: null,
      orderDetails: "",
    }).success,
    true,
  );
  assert.equal(
    createOrderSchema.safeParse({
      ...baseOrder,
      pickupLat: 29.9,
      pickupLng: 32.5,
      pickupLatitude: 29.9,
      pickupLongitude: 32.5,
    }).success,
    true,
  );
  assert.equal(
    createOrderSchema.safeParse({
      ...baseOrder,
      pickupLat: 29.9,
      pickupLng: 32.5,
      pickupLatitude: 91,
      pickupLongitude: 32.5,
    }).success,
    false,
  );
  assert.equal(
    createOrderSchema.safeParse({
      ...baseOrder,
      pickupLat: 29.9,
      pickupLng: 32.5,
      pickupLatitude: 29.9,
    }).success,
    false,
  );
});

test("allows GPS and manual selection independently for either endpoint", () => {
  assert.equal(
    createOrderSchema.safeParse({
      ...baseOrder,
      pickupLat: 29.9,
      pickupLng: 32.5,
    }).success,
    true,
  );
  assert.equal(
    createOrderSchema.safeParse({
      ...baseOrder,
      dropoffLat: 29.9,
      dropoffLng: 32.5,
    }).success,
    true,
  );
});

test("rejects GPS coordinates without an area for the same endpoint", () => {
  assert.equal(
    createOrderSchema.safeParse({
      ...baseOrder,
      pickupAreaId: null,
      pickupLat: 29.9,
      pickupLng: 32.5,
    }).success,
    false,
  );
  assert.equal(
    createOrderSchema.safeParse({
      ...baseOrder,
      dropoffAreaId: null,
      dropoffLat: 29.9,
      dropoffLng: 32.5,
    }).success,
    false,
  );
  assert.equal(
    createOrderSchema.safeParse({
      ...baseOrder,
      pickupAreaId: null,
      pickupLat: 29.9,
      pickupLng: 32.5,
      dropoffAreaId: null,
      dropoffLat: 32.5,
      dropoffLng: 29.9,
    }).success,
    false,
  );
});

test("rejects invalid area IDs, partial coordinates, and client-supplied prices", () => {
  assert.equal(
    createOrderSchema.safeParse({ ...baseOrder, dropoffAreaId: 0 }).success,
    false,
  );
  assert.equal(
    createOrderSchema.safeParse({ ...baseOrder, pickupLat: 29.9 }).success,
    false,
  );
  assert.equal(
    createOrderSchema.safeParse({ ...baseOrder, pickupLat: 91, pickupLng: 32.5 }).success,
    false,
  );
  assert.equal(
    createOrderSchema.safeParse({ ...baseOrder, farePriceEgp: "1.00" }).success,
    false,
  );
  assert.equal(
    createOrderSchema.safeParse({ ...baseOrder, expectedFarePriceEgp: "70.00" }).success,
    true,
  );
  assert.equal(
    createOrderSchema.safeParse({ ...baseOrder, expectedFarePriceEgp: "unknown" }).success,
    false,
  );
});
