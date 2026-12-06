import { z } from "zod";

export function isValidCustomerPhone(phone: string | null | undefined) {
  return typeof phone === "string" && /^01[0125]\d{8}$/.test(phone.trim());
}

export function isLocationSelectionValid(
  areaId: number | null,
  latitude: number | null,
  longitude: number | null,
) {
  const hasNoCoordinates = latitude === null && longitude === null;
  const hasValidCoordinates =
    latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;

  return (
    areaId !== null &&
    Number.isInteger(areaId) &&
    areaId > 0 &&
    (hasNoCoordinates || hasValidCoordinates)
  );
}

export const createOrderSchema = z
  .object({
    pickupAreaId: z.number().int().positive(),
    pickupDetails: z.string().trim().max(300),
    pickupLat: z.number().min(-90).max(90).nullable(),
    pickupLng: z.number().min(-180).max(180).nullable(),
    dropoffAreaId: z.number().int().positive(),
    dropoffDetails: z.string().trim().max(300),
    dropoffLat: z.number().min(-90).max(90).nullable(),
    dropoffLng: z.number().min(-180).max(180).nullable(),
    orderDetails: z.string().trim().max(2000),
    expectedFarePriceEgp: z.string().regex(/^\d{1,8}\.\d{2}$/).optional(),
  })
  .strict()
  .refine(
    ({ pickupAreaId, pickupLat, pickupLng, dropoffAreaId, dropoffLat, dropoffLng }) =>
      isLocationSelectionValid(pickupAreaId, pickupLat, pickupLng) &&
      isLocationSelectionValid(dropoffAreaId, dropoffLat, dropoffLng),
    { message: "اختر منطقة نشطة لكل موقع، وأرسل إحداثيي GPS معًا عند استخدامه." },
  );
