export type RoutingCoordinates = {
  latitude: number;
  longitude: number;
};

export class RoutingNotConfiguredError extends Error {
  constructor() {
    super("خدمة حساب مسافة الطريق غير مهيأة.");
    this.name = "RoutingNotConfiguredError";
  }
}

function getConfiguredBaseUrl() {
  const configuredBaseUrl = process.env.ROUTING_API_BASE_URL?.trim();
  if (!configuredBaseUrl) return null;

  try {
    const url = new URL(configuredBaseUrl);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username.length > 0 ||
      url.password.length > 0
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

export function isRoadRoutingConfigured() {
  return getConfiguredBaseUrl() !== null;
}

export function parseOsrmDistanceMeters(payload: unknown) {
  if (typeof payload !== "object" || payload === null || !("routes" in payload)) {
    throw new Error("استجابة خدمة المسارات غير صالحة.");
  }

  const result = payload as { code?: unknown; routes?: unknown };
  const route = Array.isArray(result.routes) ? result.routes[0] : null;
  const distance =
    typeof route === "object" && route !== null && "distance" in route
      ? route.distance
      : null;

  if (
    result.code !== "Ok" ||
    typeof distance !== "number" ||
    !Number.isFinite(distance) ||
    distance < 0
  ) {
    throw new Error("لم تتمكن خدمة المسارات من حساب الطريق.");
  }

  return distance;
}

function assertCoordinates({ latitude, longitude }: RoutingCoordinates) {
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error("إحداثيات المسار غير صالحة.");
  }
}

export async function getRoadDistanceMeters(
  origin: RoutingCoordinates,
  destination: RoutingCoordinates,
) {
  assertCoordinates(origin);
  assertCoordinates(destination);

  const baseUrl = getConfiguredBaseUrl();
  if (!baseUrl) throw new RoutingNotConfiguredError();

  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  baseUrl.pathname = `${basePath}/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
  baseUrl.search = "";
  baseUrl.hash = "";
  baseUrl.searchParams.set("overview", "false");
  baseUrl.searchParams.set("steps", "false");

  const headers = new Headers({ Accept: "application/json" });
  const apiKey = process.env.ROUTING_API_KEY?.trim();
  if (apiKey) headers.set("Authorization", `Bearer ${apiKey}`);

  const response = await fetch(baseUrl, {
    headers,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`تعذر الاتصال بخدمة المسارات (HTTP ${response.status}).`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("أعادت خدمة المسارات استجابة غير قابلة للقراءة.");
  }

  return parseOsrmDistanceMeters(payload);
}
