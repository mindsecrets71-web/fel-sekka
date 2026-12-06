import assert from "node:assert/strict";
import test from "node:test";
import {
  removePushSubscription,
  savePushSubscription,
} from "../lib/push-subscription-workflow.ts";
import { deliverOrderPushOnce } from "../lib/push-notification-delivery.ts";
import { getOrderNotificationMessage } from "../lib/order-notification-messages.ts";
import { toPersistedPermissionStatus } from "../lib/browser-permission.ts";

const subscription = {
  endpoint: "https://push.example.test/subscription/opaque-token",
  expirationTime: null,
  keys: {
    p256dh: "base64url-public-key",
    auth: "base64url-auth",
  },
};

test("saves a valid subscription without accepting a client-supplied owner", async () => {
  let saved = null;
  const store = {
    saveSubscriptionAndEnable: async (customerId, value) => {
      saved = { customerId, value };
    },
    deactivateSubscription: async () => {},
    countActiveSubscriptions: async () => 1,
    disableNotifications: async () => {},
  };
  const result = await savePushSubscription(
    "session-customer-id",
    { ...subscription, customerId: "another-customer" },
    store,
  );
  assert.equal(result.status, 400);
  assert.equal(saved, null);

  const validResult = await savePushSubscription(
    "session-customer-id",
    subscription,
    store,
  );
  assert.equal(validResult.status, 201);
  assert.deepEqual(saved, {
    customerId: "session-customer-id",
    value: subscription,
  });
});

test("deactivates an owned subscription and disables preferences when none remain", async () => {
  const calls = [];
  const store = {
    saveSubscriptionAndEnable: async () => {},
    deactivateSubscription: async (customerId, endpoint) => calls.push({ customerId, endpoint }),
    countActiveSubscriptions: async () => 0,
    disableNotifications: async (customerId) => calls.push({ disabledCustomerId: customerId }),
  };
  const result = await removePushSubscription(
    "session-customer-id",
    { endpoint: subscription.endpoint },
    store,
  );

  assert.equal(result.status, 200);
  assert.deepEqual(calls, [
    { customerId: "session-customer-id", endpoint: subscription.endpoint },
    { disabledCustomerId: "session-customer-id" },
  ]);
});

test("claims a delivery once so repeated processing cannot send a duplicate", async () => {
  let pending = true;
  let sends = 0;
  let sentCount = 0;
  const store = {
    claimPendingDelivery: async () => {
      if (!pending) return false;
      pending = false;
      return true;
    },
    markDeliverySent: async () => {
      sentCount += 1;
    },
    markDeliveryFailed: async () => {},
  };
  const send = async () => {
    sends += 1;
  };

  assert.equal(
    await deliverOrderPushOnce("event-1", "sub-1", store, send),
    "sent",
  );
  assert.equal(
    await deliverOrderPushOnce("event-1", "sub-1", store, send),
    "already-processed",
  );
  assert.equal(sends, 1);
  assert.equal(sentCount, 1);
});

test("maps only supported order lifecycle statuses to customer notifications", () => {
  assert.deepEqual(getOrderNotificationMessage("received"), {
    title: "تم استلام طلبك",
    body: "تم تسجيل طلب التوصيل بنجاح.",
  });
  assert.deepEqual(getOrderNotificationMessage("in_transit"), {
    title: "طلبك خرج للتوصيل",
    body: "طلبك في الطريق إليك.",
  });
  assert.equal(getOrderNotificationMessage("cancelled"), null);
});

test("persists permission reports without treating unknown as granted", () => {
  assert.equal(toPersistedPermissionStatus("granted"), "GRANTED");
  assert.equal(toPersistedPermissionStatus("denied"), "DENIED");
  assert.equal(toPersistedPermissionStatus("prompt"), "PROMPT");
  assert.equal(toPersistedPermissionStatus("unknown"), "UNKNOWN");
});
