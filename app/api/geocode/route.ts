import { NextResponse } from "next/server";

type BigDataCloudResponse = {
  locality?: unknown;
  city?: unknown;
  principalSubdivision?: unknown;
  localityInfo?: {
    administrative?: unknown;
    informative?: unknown;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asName(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (isRecord(value) && typeof value.name === "string" && value.name.trim()) {
    return value.name.trim();
  }
  return null;
}

function getNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(asName)
    .filter((name): name is string => name !== null);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latitude = Number(searchParams.get("lat"));
  const longitude = Number(searchParams.get("lng"));

  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return NextResponse.json(
      { error: "إحداثيات الموقع غير صالحة." },
      { status: 400 },
    );
  }

  const url = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("localityLanguage", "ar");

  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error("BigDataCloud reverse geocoding failed:", response.status);
      return NextResponse.json(
        { error: "تعذر تحويل موقعك إلى منطقة حاليًا." },
        { status: 502 },
      );
    }

    const result: unknown = await response.json();
    if (!isRecord(result)) {
      return NextResponse.json(
        { error: "استجابة خدمة تحديد الموقع غير صالحة." },
        { status: 502 },
      );
    }

    const data = result as BigDataCloudResponse;
    const localityInfo = isRecord(data.localityInfo) ? data.localityInfo : {};
    const candidates = [
      asName(data.locality),
      asName(data.city),
      ...getNames(localityInfo.informative),
      ...getNames(localityInfo.administrative),
      asName(data.principalSubdivision),
    ].filter((name): name is string => name !== null);
    const uniqueCandidates = [...new Set(candidates)];

    return NextResponse.json({
      areaName: uniqueCandidates[0] ?? null,
      candidates: uniqueCandidates,
    });
  } catch (error) {
    console.error("Failed to reverse geocode customer location:", error);
    return NextResponse.json(
      { error: "تعذر الاتصال بخدمة تحديد الموقع. اختر المنطقة يدويًا." },
      { status: 502 },
    );
  }
}
