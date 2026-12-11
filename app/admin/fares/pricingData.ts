export type PricingArea = {
  id: number;
  nameAr: string;
};

export type PricingRoute = {
  id: number;
  fromAreaId: number;
  toAreaId: number;
  from: string;
  to: string;
  price: number;
  isActive: boolean;
};

export type PricingData = {
  areas: PricingArea[];
  routes: PricingRoute[];
};

type ApiFare = {
  id: number;
  lowerAreaId: number;
  upperAreaId: number;
  currentPriceEgp: string | null;
  lowerArea: PricingArea;
  upperArea: PricingArea;
};

type ApiPricingData = {
  areas: PricingArea[];
  fares: ApiFare[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPricingArea(value: unknown): value is PricingArea {
  return (
    isRecord(value) &&
    typeof value.id === "number" &&
    typeof value.nameAr === "string"
  );
}

function isApiFare(value: unknown): value is ApiFare {
  return (
    isRecord(value) &&
    typeof value.id === "number" &&
    typeof value.lowerAreaId === "number" &&
    typeof value.upperAreaId === "number" &&
    (value.currentPriceEgp === null || typeof value.currentPriceEgp === "string") &&
    isPricingArea(value.lowerArea) &&
    isPricingArea(value.upperArea)
  );
}

function isApiPricingData(value: unknown): value is ApiPricingData {
  return (
    isRecord(value) &&
    Array.isArray(value.areas) &&
    value.areas.every(isPricingArea) &&
    Array.isArray(value.fares) &&
    value.fares.every(isApiFare)
  );
}

export function mapPricingData(payload: unknown): PricingData {
  if (!isApiPricingData(payload)) {
    throw new Error("استجابة الأسعار غير صالحة.");
  }

  const routes = payload.fares.flatMap((fare) => {
    if (fare.currentPriceEgp === null) return [];
    const price = Number(fare.currentPriceEgp);
    if (!Number.isFinite(price)) {
      throw new Error("توجد قيمة سعر غير صالحة في قاعدة البيانات.");
    }

    return [{
      id: fare.id,
      fromAreaId: fare.lowerAreaId,
      toAreaId: fare.upperAreaId,
      from: fare.lowerArea.nameAr,
      to: fare.upperArea.nameAr,
      price,
      isActive: true,
    }];
  });

  return { areas: payload.areas, routes };
}

async function readError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  if (isRecord(body) && typeof body.error === "string") return body.error;
  return fallback;
}

export async function loadPricingData(): Promise<PricingData> {
  const response = await fetch("/api/admin/fares", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(await readError(response, "تعذر تحميل الأسعار."));
  }

  const payload: unknown = await response.json().catch(() => null);
  return mapPricingData(payload);
}

export async function savePricingRoute(
  fromAreaId: number,
  toAreaId: number,
  price: string,
) {
  const response = await fetch("/api/admin/fares", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      firstAreaId: fromAreaId,
      secondAreaId: toAreaId,
      priceEgp: price,
    }),
  });
  if (!response.ok) {
    throw new Error(await readError(response, "تعذر حفظ سعر المشوار."));
  }
}

export async function deletePricingRoute(routeId: number) {
  const response = await fetch("/api/admin/fares", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fareId: routeId }),
  });
  if (!response.ok) {
    throw new Error(await readError(response, "تعذر حذف سعر المشوار."));
  }
}
