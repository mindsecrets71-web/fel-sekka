"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type CoordinateStatus = "NOT_ADDED" | "UNDER_REVIEW" | "APPROVED";

type Area = {
  id: number;
  nameAr: string;
  areaReferencePriceEgp: number | null;
  latitude: number | null;
  longitude: number | null;
  coordinateStatus: CoordinateStatus;
  coordinateSource: string | null;
  coordinatesSubmittedAt: string | null;
  coordinatesReviewedAt: string | null;
};

type Draft = {
  latitude: string;
  longitude: string;
  coordinateSource: string;
};

const statusDetails: Record<CoordinateStatus, { label: string; className: string }> = {
  NOT_ADDED: {
    label: "إحداثيات غير مضافة",
    className: "bg-slate-100 text-slate-700",
  },
  UNDER_REVIEW: {
    label: "قيد المراجعة",
    className: "bg-amber-100 text-amber-900",
  },
  APPROVED: {
    label: "معتمدة",
    className: "bg-emerald-100 text-emerald-800",
  },
};

function isArea(value: unknown): value is Area {
  if (typeof value !== "object" || value === null) return false;
  const area = value as Record<string, unknown>;
  return (
    typeof area.id === "number" &&
    typeof area.nameAr === "string" &&
    (area.areaReferencePriceEgp === null || typeof area.areaReferencePriceEgp === "number") &&
    (area.latitude === null || typeof area.latitude === "number") &&
    (area.longitude === null || typeof area.longitude === "number") &&
    (area.coordinateStatus === "NOT_ADDED" ||
      area.coordinateStatus === "UNDER_REVIEW" ||
      area.coordinateStatus === "APPROVED") &&
    (area.coordinateSource === null || typeof area.coordinateSource === "string") &&
    (area.coordinatesSubmittedAt === null || typeof area.coordinatesSubmittedAt === "string") &&
    (area.coordinatesReviewedAt === null || typeof area.coordinatesReviewedAt === "string")
  );
}

function createDraft(area: Area): Draft {
  return {
    latitude: area.latitude?.toString() ?? "",
    longitude: area.longitude?.toString() ?? "",
    coordinateSource: area.coordinateSource ?? "",
  };
}

function hasUnsavedChanges(area: Area, draft: Draft) {
  const saved = createDraft(area);
  return (
    draft.latitude !== saved.latitude ||
    draft.longitude !== saved.longitude ||
    draft.coordinateSource !== saved.coordinateSource
  );
}

async function readError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return fallback;
}

export default function AreaCoordinatesManager({
  initialAreas,
  initialRoutingConfigured,
}: {
  initialAreas: Area[];
  initialRoutingConfigured: boolean;
}) {
  const [areas, setAreas] = useState<Area[]>(initialAreas);
  const [drafts, setDrafts] = useState<Record<number, Draft>>(() =>
    Object.fromEntries(initialAreas.map((area) => [area.id, createDraft(area)])),
  );
  const [routingConfigured, setRoutingConfigured] = useState(initialRoutingConfigured);
  const [loading, setLoading] = useState(false);
  const [busyAreaId, setBusyAreaId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [originId, setOriginId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [distanceMessage, setDistanceMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  async function loadAreas() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/areas", { cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response, "تعذر تحميل المناطق."));

      const payload: unknown = await response.json();
      if (
        typeof payload !== "object" ||
        payload === null ||
        !("areas" in payload) ||
        !Array.isArray(payload.areas) ||
        !payload.areas.every(isArea) ||
        !("routingConfigured" in payload) ||
        typeof payload.routingConfigured !== "boolean"
      ) {
        throw new Error("استجابة المناطق غير صالحة.");
      }

      setAreas(payload.areas);
      setDrafts(Object.fromEntries(payload.areas.map((area) => [area.id, createDraft(area)])));
      setRoutingConfigured(payload.routingConfigured);
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر تحميل المناطق.");
    } finally {
      setLoading(false);
    }
  }

  const filteredAreas = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("ar");
    if (!query) return areas;
    return areas.filter((area) => area.nameAr.toLocaleLowerCase("ar").includes(query));
  }, [areas, search]);

  const approvedAreas = useMemo(
    () =>
      areas.filter(
        (area) =>
          area.coordinateStatus === "APPROVED" &&
          area.latitude !== null &&
          area.longitude !== null,
      ),
    [areas],
  );

  function updateDraft(areaId: number, field: keyof Draft, value: string) {
    setDrafts((current) => ({
      ...current,
      [areaId]: { ...current[areaId], [field]: value },
    }));
  }

  async function saveCoordinates(area: Area) {
    const draft = drafts[area.id] ?? createDraft(area);
    const latitudeText = draft.latitude.trim();
    const longitudeText = draft.longitude.trim();

    if (Boolean(latitudeText) !== Boolean(longitudeText)) {
      setErrorMessage("أدخل خط العرض والطول معًا أو امسح كليهما.");
      return;
    }

    const latitude = latitudeText ? Number(latitudeText) : null;
    const longitude = longitudeText ? Number(longitudeText) : null;
    if (
      (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
      (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))
    ) {
      setErrorMessage("تحقق من نطاق خط العرض والطول.");
      return;
    }
    if (
      latitude !== null &&
      longitude !== null &&
      draft.coordinateSource.trim().length < 4
    ) {
      setErrorMessage("أضف مصدرًا موثقًا للإحداثيات قبل إرسالها للمراجعة.");
      return;
    }

    setBusyAreaId(area.id);
    setErrorMessage("");
    setDistanceMessage("");
    try {
      const response = await fetch(`/api/admin/areas/${area.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude,
          longitude,
          coordinateSource: draft.coordinateSource,
        }),
      });
      if (!response.ok) throw new Error(await readError(response, "تعذر حفظ الإحداثيات."));

      const updated: unknown = await response.json();
      if (!isArea(updated)) throw new Error("استجابة تحديث المنطقة غير صالحة.");
      setAreas((current) => current.map((item) => (item.id === area.id ? updated : item)));
      setDrafts((current) => ({ ...current, [area.id]: createDraft(updated) }));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر حفظ الإحداثيات.");
    } finally {
      setBusyAreaId(null);
    }
  }

  async function approveCoordinates(area: Area) {
    setBusyAreaId(area.id);
    setErrorMessage("");
    setDistanceMessage("");
    try {
      const response = await fetch(`/api/admin/areas/${area.id}/approve`, { method: "POST" });
      if (!response.ok) throw new Error(await readError(response, "تعذر اعتماد الإحداثيات."));
      await loadAreas();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر اعتماد الإحداثيات.");
    } finally {
      setBusyAreaId(null);
    }
  }

  async function testDistance() {
    if (!originId || !destinationId) {
      setErrorMessage("اختر منطقتين مختلفتين لاختبار المسافة.");
      return;
    }

    setBusyAreaId(-1);
    setErrorMessage("");
    setDistanceMessage("");
    try {
      const query = new URLSearchParams({ originId, destinationId });
      const response = await fetch(`/api/admin/area-distance?${query.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await readError(response, "تعذر اختبار المسافة."));

      const result: unknown = await response.json();
      if (
        typeof result !== "object" ||
        result === null ||
        !("distanceKm" in result) ||
        typeof result.distanceKm !== "number" ||
        !("origin" in result) ||
        typeof result.origin !== "string" ||
        !("destination" in result) ||
        typeof result.destination !== "string"
      ) {
        throw new Error("استجابة المسافة غير صالحة.");
      }
      setDistanceMessage(
        `المسافة التقديرية على الطريق بين ${result.origin} و${result.destination}: ${result.distanceKm.toFixed(2)} كم. لم يُحسب سعر الرحلة.`,
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر اختبار المسافة.");
    } finally {
      setBusyAreaId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-teal-100">لوحة الإدارة · محافظة السويس</p>
              <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">مراجعة إحداثيات المناطق</h1>
            </div>
            <nav className="flex flex-wrap gap-2">
              <Link
                href="/admin"
                className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                لوحة الإدارة
              </Link>
              <Link
                href="/admin/areas/manage"
                className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                أسماء المناطق
              </Link>
              <Link
                href="/admin/orders"
                className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                إدارة الطلبات
              </Link>
              <Link
                href="/admin/fares"
                className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                إدارة أسعار المشاوير
              </Link>
            </nav>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-teal-50 sm:text-base">
            أدخل الإحداثيات من مصدر موثوق، ثم أرسلها للمراجعة. لن تُعتمد إلا بالضغط الصريح على
            زر الاعتماد، ولا تُستخدم لحساب أجرة رحلة.
          </p>
        </header>

        <section className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-950">
          الأسعار الظاهرة أسعار مرجعية للمناطق فقط. لم يتم تفعيل تسعير الرحلات. لا تدخل إحداثيات
          تقديرية أو غير موثقة.
        </section>

        {errorMessage ? (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {errorMessage}
          </p>
        ) : null}

        {loading ? (
          <p className="mt-8 text-center text-slate-600">جارٍ تحميل المناطق...</p>
        ) : (
          <>
            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">اختبار مسافة الطريق</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    متاح فقط بين منطقتين ذواتي إحداثيات معتمدة وبعد إعداد خدمة المسارات.
                  </p>
                </div>
                <span className="text-sm font-semibold text-slate-600">
                  خدمة المسارات: {routingConfigured ? "مهيأة" : "غير مهيأة"}
                </span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <select
                  aria-label="منطقة البداية"
                  value={originId}
                  onChange={(event) => setOriginId(event.target.value)}
                  className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">منطقة البداية</option>
                  {approvedAreas.map((area) => (
                    <option key={area.id} value={area.id}>{area.nameAr}</option>
                  ))}
                </select>
                <select
                  aria-label="منطقة النهاية"
                  value={destinationId}
                  onChange={(event) => setDestinationId(event.target.value)}
                  className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">منطقة النهاية</option>
                  {approvedAreas.map((area) => (
                    <option key={area.id} value={area.id}>{area.nameAr}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={testDistance}
                  disabled={!routingConfigured || approvedAreas.length < 2 || busyAreaId !== null}
                  className="min-h-12 rounded-xl bg-teal-700 px-5 font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  اختبار المسافة
                </button>
              </div>
              {distanceMessage ? (
                <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
                  {distanceMessage}
                </p>
              ) : null}
            </section>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-semibold text-slate-700">
                {areas.length} منطقة · {approvedAreas.length} إحداثيات معتمدة
              </p>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث باسم المنطقة"
                aria-label="ابحث باسم المنطقة"
                className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 sm:max-w-sm"
              />
            </div>

            <section className="mt-4 grid gap-4 lg:grid-cols-2">
              {filteredAreas.map((area) => {
                const draft = drafts[area.id] ?? createDraft(area);
                const status = statusDetails[area.coordinateStatus];
                const busy = busyAreaId === area.id;
                const unsavedChanges = hasUnsavedChanges(area, draft);

                return (
                  <article key={area.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">{area.nameAr}</h3>
                        <p className="mt-1 text-sm text-slate-600">
                          السعر المرجعي: {area.areaReferencePriceEgp ?? "غير مسجل"} جنيه
                        </p>
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${status.className}`}>
                        {status.label}
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <label className="text-sm font-semibold text-slate-700">
                        خط العرض
                        <input
                          type="number"
                          inputMode="decimal"
                          min="-90"
                          max="90"
                          step="any"
                          value={draft.latitude}
                          onChange={(event) => updateDraft(area.id, "latitude", event.target.value)}
                          className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
                        />
                      </label>
                      <label className="text-sm font-semibold text-slate-700">
                        خط الطول
                        <input
                          type="number"
                          inputMode="decimal"
                          min="-180"
                          max="180"
                          step="any"
                          value={draft.longitude}
                          onChange={(event) => updateDraft(area.id, "longitude", event.target.value)}
                          className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
                        />
                      </label>
                    </div>

                    <label className="mt-3 block text-sm font-semibold text-slate-700">
                      مصدر الإحداثيات
                      <input
                        type="text"
                        maxLength={500}
                        value={draft.coordinateSource}
                        onChange={(event) => updateDraft(area.id, "coordinateSource", event.target.value)}
                        placeholder="مرجع موثوق أو رابط المصدر"
                        className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
                      />
                    </label>

                    {area.coordinateSource ? (
                      <p className="mt-2 break-words text-xs text-slate-500">
                        المصدر المسجل: {area.coordinateSource}
                      </p>
                    ) : null}

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => saveCoordinates(area)}
                        disabled={busy || busyAreaId !== null}
                        className="min-h-11 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                      >
                        {busy ? "جارٍ الحفظ..." : "حفظ وإرسال للمراجعة"}
                      </button>
                      {area.coordinateStatus === "UNDER_REVIEW" ? (
                        <button
                          type="button"
                          onClick={() => approveCoordinates(area)}
                          disabled={busyAreaId !== null || unsavedChanges}
                          title={unsavedChanges ? "احفظ التعديلات أولًا" : undefined}
                          className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          اعتماد الإحداثيات
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </section>
            {filteredAreas.length === 0 ? (
              <p className="mt-8 rounded-xl bg-white p-6 text-center text-slate-600">
                لا توجد منطقة تطابق البحث.
              </p>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
