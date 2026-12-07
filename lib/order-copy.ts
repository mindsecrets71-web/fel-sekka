type OrderCopyInput = {
  customer: { fullName: string | null; phone: string | null };
  pickupAreaName: string | null;
  pickupGovernorateName?: string | null;
  pickupAddress: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  dropoffAreaName: string | null;
  dropoffGovernorateName?: string | null;
  dropoffAddress: string | null;
  dropoffLat: number | null;
  dropoffLng: number | null;
  details: string | null;
};

export function getLocationMapUrl(latitude: number | null, longitude: number | null) {
  const hasCoordinates =
    latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180;

  return hasCoordinates
    ? `https://www.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}`
    : null;
}

function formatLocation(
  areaName: string | null,
  governorateName: string | null | undefined,
  address: string | null,
  latitude: number | null,
  longitude: number | null,
) {
  const mapUrl = getLocationMapUrl(latitude, longitude);
  const locationName = [areaName?.trim(), governorateName?.trim()]
    .filter((name): name is string => Boolean(name))
    .join("، ");
  return [
    `المنطقة: ${locationName || "غير محددة"}`,
    mapUrl ? `GPS: ${mapUrl}` : null,
    address?.trim() ? `العنوان: ${address.trim()}` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" | ");
}

export function formatOrderForWhatsApp(order: OrderCopyInput) {
  return [
    `طلب جديد: ${order.customer.fullName?.trim() || "اسم غير مسجل"}`,
    `التليفون: ${order.customer.phone || "غير مسجل"}`,
    `من: ${formatLocation(
      order.pickupAreaName,
      order.pickupGovernorateName,
      order.pickupAddress,
      order.pickupLat,
      order.pickupLng,
    )}`,
    `إلى: ${formatLocation(
      order.dropoffAreaName,
      order.dropoffGovernorateName,
      order.dropoffAddress,
      order.dropoffLat,
      order.dropoffLng,
    )}`,
    `تفاصيل: ${order.details?.trim() || "لا توجد"}`,
  ].join("\n");
}
