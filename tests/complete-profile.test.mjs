import assert from "node:assert/strict";
import test from "node:test";
import { saveCustomerProfile } from "../lib/profile-completion.ts";

const validProfile = {
  name: "عميل تجريبي",
  phone: "01012345678",
  governorate: "السويس",
  agree: true,
};

function createStore(overrides = {}) {
  const calls = { updated: null, customerLookup: null };
  const store = {
    findAdminByEmail: async () => null,
    findCustomerByEmail: async (email) => {
      calls.customerLookup = email;
      return { id: "customer-from-session", isActive: true };
    },
    isActiveGovernorate: async (name) => name === "السويس",
    updateCustomerProfile: async (customerId, data) => {
      calls.updated = { customerId, data };
      return 1;
    },
    ...overrides,
  };
  return { store, calls };
}

test("updates the existing active customer selected from the session email", async () => {
  const { store, calls } = createStore();
  const result = await saveCustomerProfile(
    "customer@example.com",
    validProfile,
    store,
  );

  assert.equal(result.status, 200);
  assert.equal(calls.customerLookup, "customer@example.com");
  assert.deepEqual(calls.updated, {
    customerId: "customer-from-session",
    data: {
      fullName: validProfile.name,
      phone: validProfile.phone,
      governorate: validProfile.governorate,
    },
  });
});

test("rejects invalid fields, unknown governorates, and extra client identity fields", async () => {
  const invalidProfiles = [
    { ...validProfile, name: " " },
    { ...validProfile, phone: "12345" },
    { ...validProfile, agree: false },
    { ...validProfile, customerId: "another-customer" },
    { ...validProfile, email: "another-customer@example.com" },
  ];

  for (const profile of invalidProfiles) {
    const { store, calls } = createStore();
    const result = await saveCustomerProfile("customer@example.com", profile, store);
    assert.equal(result.status, 400);
    assert.equal(calls.updated, null);
  }

  const { store, calls } = createStore({
    isActiveGovernorate: async () => false,
  });
  const result = await saveCustomerProfile("customer@example.com", validProfile, store);
  assert.equal(result.status, 400);
  assert.equal(calls.updated, null);
});

test("rejects unauthenticated, admin, missing, and inactive customer accounts", async () => {
  let databaseCalls = 0;
  let customerLookups = 0;
  const store = createStore({
    findAdminByEmail: async () => {
      databaseCalls += 1;
      return { id: "admin-id" };
    },
    findCustomerByEmail: async () => {
      customerLookups += 1;
      return { id: "customer-id", isActive: true };
    },
  }).store;

  const unauthenticated = await saveCustomerProfile(null, validProfile, store);
  assert.equal(unauthenticated.status, 401);
  assert.equal(databaseCalls, 0);

  const admin = await saveCustomerProfile("admin@example.com", validProfile, store);
  assert.equal(admin.status, 403);
  assert.equal(databaseCalls, 1);
  assert.equal(customerLookups, 0);

  const missingCustomer = await saveCustomerProfile(
    "customer@example.com",
    validProfile,
    createStore({ findCustomerByEmail: async () => null }).store,
  );
  assert.equal(missingCustomer.status, 403);

  const inactiveCustomer = await saveCustomerProfile(
    "customer@example.com",
    validProfile,
    createStore({
      findCustomerByEmail: async () => ({ id: "customer-id", isActive: false }),
    }).store,
  );
  assert.equal(inactiveCustomer.status, 403);
});
