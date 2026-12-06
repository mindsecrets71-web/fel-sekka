import assert from "node:assert/strict";
import test from "node:test";

const confirmation = "I_CONFIRM_DISPOSABLE_TEST_DATABASE";
const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim() ?? "";
const applicationDatabaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const appUrlValue = process.env.ORDER_FLOW_TEST_BASE_URL?.trim() ?? "";
const testOrderId = process.env.ORDER_FLOW_TEST_ORDER_ID?.trim() ?? "";
const testOrderNumber = process.env.ORDER_FLOW_TEST_ORDER_NUMBER?.trim() ?? "";
const adminCookie = process.env.ORDER_FLOW_TEST_ADMIN_COOKIE?.trim() ?? "";
const customerCookie = process.env.ORDER_FLOW_TEST_CUSTOMER_COOKIE?.trim() ?? "";

function isDisposableDatabase(url) {
  try {
    const databaseName = decodeURIComponent(new URL(url).pathname.slice(1)).toLowerCase();
    return /(^|[-_])test($|[-_])/.test(databaseName);
  } catch {
    return false;
  }
}

function isLoopbackHttpUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname) &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

const missingConfiguration =
  process.env.ORDER_FLOW_TEST_CONFIRMATION !== confirmation
    ? `Set ORDER_FLOW_TEST_CONFIRMATION=${confirmation}.`
    : !testDatabaseUrl ||
        !applicationDatabaseUrl ||
        testDatabaseUrl !== applicationDatabaseUrl ||
        !isDisposableDatabase(testDatabaseUrl)
      ? "Set DATABASE_URL and TEST_DATABASE_URL to the same disposable database whose name contains 'test'."
      : !isLoopbackHttpUrl(appUrlValue)
        ? "ORDER_FLOW_TEST_BASE_URL must be an http://localhost or loopback URL."
        : !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(testOrderId) ||
            !testOrderNumber.startsWith("TEST-")
          ? "Provide the UUID and TEST-prefixed order number of a disposable test order."
          : !adminCookie || !customerCookie || /[\r\n]/.test(adminCookie + customerCookie)
            ? "Provide test-session Cookie headers for an active test admin and its customer."
            : null;

async function readApiJson(path, init) {
  const response = await fetch(new URL(path, appUrlValue), init);
  assert.equal(response.status, 200, `Expected ${path} to return HTTP 200.`);
  return response.json();
}

function findAdminOrder(data) {
  assert.ok(Array.isArray(data.orders), "Admin response must include an orders list.");
  const matches = data.orders.filter(
    (order) =>
      typeof order === "object" &&
      order !== null &&
      "id" in order &&
      order.id === testOrderId,
  );
  assert.equal(matches.length, 1, "The test order must appear exactly once in the admin list.");
  assert.equal(matches[0].orderNumber, testOrderNumber);
  return matches[0];
}

function findCustomerOrder(data) {
  assert.ok(Array.isArray(data.orders), "Customer response must include an orders list.");
  const matches = data.orders.filter(
    (order) =>
      typeof order === "object" &&
      order !== null &&
      "orderNumber" in order &&
      order.orderNumber === testOrderNumber,
  );
  assert.equal(matches.length, 1, "The test customer must see exactly one matching order.");
  return matches[0];
}

function getStatusCode(order) {
  assert.ok(typeof order.status === "object" && order.status !== null);
  assert.ok("code" in order.status && typeof order.status.code === "string");
  return order.status.code;
}

test(
  "admin receives a test order and its status update reaches that customer",
  { skip: missingConfiguration ?? false, timeout: 30_000 },
  async () => {
    const adminHeaders = { Cookie: adminCookie };
    const customerHeaders = { Cookie: customerCookie };
    const adminBefore = await readApiJson("/api/admin/orders", { headers: adminHeaders });
    const receivedAdminOrder = findAdminOrder(adminBefore);
    assert.equal(getStatusCode(receivedAdminOrder), "received");
    assert.equal(receivedAdminOrder.pickupSource, "gps");
    assert.equal(receivedAdminOrder.dropoffSource, "gps");
    assert.ok(Number.isFinite(receivedAdminOrder.pickupLat));
    assert.ok(Number.isFinite(receivedAdminOrder.pickupLng));
    assert.ok(Number.isFinite(receivedAdminOrder.dropoffLat));
    assert.ok(Number.isFinite(receivedAdminOrder.dropoffLng));

    const customerBefore = await readApiJson("/api/orders", { headers: customerHeaders });
    const receivedCustomerOrder = findCustomerOrder(customerBefore);
    assert.equal(getStatusCode(receivedCustomerOrder), "received");

    const updateResponse = await fetch(new URL(`/api/admin/orders/${testOrderId}`, appUrlValue), {
      method: "PATCH",
      headers: {
        ...adminHeaders,
        "Content-Type": "application/json",
        Origin: appUrlValue.replace(/\/$/, ""),
      },
      body: JSON.stringify({
        statusCode: "waiting_courier",
        note: "isolated order-flow integration test",
      }),
    });
    assert.equal(updateResponse.status, 200, "The admin must be able to advance the test order.");

    const adminAfter = await readApiJson("/api/admin/orders", { headers: adminHeaders });
    const updatedAdminOrder = findAdminOrder(adminAfter);
    assert.equal(getStatusCode(updatedAdminOrder), "waiting_courier");

    const customerAfter = await readApiJson("/api/orders", { headers: customerHeaders });
    const updatedCustomerOrder = findCustomerOrder(customerAfter);
    assert.equal(getStatusCode(updatedCustomerOrder), "waiting_courier");
  },
);
