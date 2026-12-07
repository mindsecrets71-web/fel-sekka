import assert from "node:assert/strict";
import test from "node:test";
import { formatOrderForWhatsApp, getLocationMapUrl } from "../lib/order-copy.ts";

test("formats the requested order details with clickable GPS map URLs", () => {
  const text = formatOrderForWhatsApp({
    customer: { fullName: "أحمد علي", phone: "01012345678" },
    pickupAreaName: "السويس",
    pickupAddress: "شارع النيل، عمارة 4",
    pickupLat: 29.9667,
    pickupLng: 32.5498,
    dropoffAreaName: "المعمل",
    dropoffAddress: null,
    dropoffLat: null,
    dropoffLng: null,
    details: "اتصل عند الوصول",
  });

  assert.match(text, /^طلب جديد: أحمد علي\nالتليفون: 01012345678/m);
  assert.match(text, /من: المنطقة: السويس \| GPS: https:\/\/www\.google\.com\/maps\?q=29\.9667%2C32\.5498 \| العنوان: شارع النيل، عمارة 4/);
  assert.match(text, /إلى: المنطقة: المعمل/);
  assert.match(text, /تفاصيل: اتصل عند الوصول/);
});

test("rejects invalid coordinates and uses readable fallbacks for missing data", () => {
  assert.equal(getLocationMapUrl(91, 32.5), null);
  assert.equal(
    formatOrderForWhatsApp({
      customer: { fullName: null, phone: null },
      pickupAreaName: null,
      pickupAddress: null,
      pickupLat: null,
      pickupLng: null,
      dropoffAreaName: "المعمل",
      dropoffAddress: null,
      dropoffLat: null,
      dropoffLng: null,
      details: null,
    }),
    "طلب جديد: اسم غير مسجل\nالتليفون: غير مسجل\nمن: المنطقة: غير محددة\nإلى: المنطقة: المعمل\nتفاصيل: لا توجد",
  );
});

test("includes the governorate in WhatsApp location details when provided", () => {
  const text = formatOrderForWhatsApp({
    customer: { fullName: "أحمد علي", phone: "01012345678" },
    pickupAreaName: null,
    pickupGovernorateName: "السويس",
    pickupAddress: null,
    pickupLat: 29.9667,
    pickupLng: 32.5498,
    dropoffAreaName: "المعمل",
    dropoffGovernorateName: "السويس",
    dropoffAddress: null,
    dropoffLat: null,
    dropoffLng: null,
    details: null,
  });

  assert.match(text, /من: المنطقة: السويس \| GPS: https:\/\/www\.google\.com\/maps\?q=29\.9667%2C32\.5498/);
  assert.match(text, /إلى: المنطقة: المعمل، السويس/);
});
