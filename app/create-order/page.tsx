"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";

type Area = { id: number; nameAr: string; areaReferencePriceEgp: number | null };
type LocationKind = "pickup" | "dropoff";
type AreaSearch = Record<LocationKind, string>;
type FareQuote =
  | { pairKey: string; status: "available"; priceEgp: string }
  | { pairKey: string; status: "unavailable"; message: string };

const SUEZ_GOVERNORATE_NAME = "السويس";
const idempotencyStorageKey = "fel-sekka:create-order";

function PinIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
      <path
        d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="10" r="2.5" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function CrosshairIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 40 40" fill="none">
      <circle cx="20" cy="20" r="10" stroke="currentColor" strokeWidth="3" />
      <circle cx="20" cy="20" r="3" fill="currentColor" />
      <path
        d="M20 2v7m0 22v7M2 20h7m22 0h7"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
      <path
        d="m5 12 4.5 4.5L19 7"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronDownIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
      <path
        d="m6 9 6 6 6-6"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SendIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
      <path
        d="m21 3-7.2 18-3.6-7.2L3 10.2 21 3Zm0 0L10.2 13.8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function normalizeSearch(value: string) {
  return value
    .toLocaleLowerCase("ar")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .trim();
}

export default function CreateOrderPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoadingAreas, setIsLoadingAreas] = useState(true);
  const [areasError, setAreasError] = useState("");
  const [areaSearch, setAreaSearches] = useState<AreaSearch>({ pickup: "", dropoff: "" });
  const [openAreaPicker, setOpenAreaPicker] = useState<LocationKind | null>(null);
  const [locating, setLocating] = useState<LocationKind | null>(null);
  const [fareQuote, setFareQuote] = useState<FareQuote | null>(null);
  const [formError, setFormError] = useState("");
  const locationRequestId = useRef<Record<LocationKind, number>>({ pickup: 0, dropoff: 0 });

  const [formData, setFormData] = useState({
    pickupAreaId: null as number | null,
    pickupDetails: "",
    pickupLat: null as number | null,
    pickupLng: null as number | null,
    dropoffAreaId: null as number | null,
    dropoffDetails: "",
    dropoffLat: null as number | null,
    dropoffLng: null as number | null,
    orderDetails: "",
  });

  const pickupGpsSelected = formData.pickupLat !== null && formData.pickupLng !== null;
  const dropoffGpsSelected = formData.dropoffLat !== null && formData.dropoffLng !== null;
  
  const pickupSelected = formData.pickupAreaId !== null || pickupGpsSelected;
  const dropoffSelected = formData.dropoffAreaId !== null || dropoffGpsSelected;
  
  const farePairKey =
    formData.pickupAreaId !== null && formData.dropoffAreaId !== null
      ? `${formData.pickupAreaId}:${formData.dropoffAreaId}`
      : null;
  const currentFareQuote =
    farePairKey !== null && fareQuote?.pairKey === farePairKey ? fareQuote : null;

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    } else if (status === "authenticated" && session?.user?.role !== "customer") {
      router.replace(session?.user?.role === "admin" ? "/admin/orders" : "/login");
    }
  }, [router, session?.user?.role, status]);

  useEffect(() => {
    if (status !== "authenticated" || session?.user?.role !== "customer") return;

    const controller = new AbortController();
    async function loadAreas() {
      try {
        const query = new URLSearchParams({ governorate: SUEZ_GOVERNORATE_NAME });
        const response = await fetch(`/areas?${query.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("تعذر تحميل المناطق. حاول تحديث الصفحة.");

        const data: unknown = await response.json();
        if (
          !Array.isArray(data) ||
          !data.every(
            (area): area is Area =>
              typeof area === "object" &&
              area !== null &&
              "id" in area &&
              typeof area.id === "number" &&
              "nameAr" in area &&
              typeof area.nameAr === "string" &&
              "areaReferencePriceEgp" in area &&
              (area.areaReferencePriceEgp === null || typeof area.areaReferencePriceEgp === "number"),
          )
        ) {
          throw new Error("تعذر قراءة قائمة المناطق.");
        }
        setAreas(data);
        setAreasError("");
      } catch (error) {
        if (!controller.signal.aborted) {
          setAreasError(error instanceof Error ? error.message : "تعذر تحميل المناطق.");
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingAreas(false);
      }
    }

    function refreshAreasWhenVisible() {
      if (document.visibilityState === "visible") void loadAreas();
    }

    window.addEventListener("focus", refreshAreasWhenVisible);
    document.addEventListener("visibilitychange", refreshAreasWhenVisible);
    void loadAreas();
    return () => {
      window.removeEventListener("focus", refreshAreasWhenVisible);
      document.removeEventListener("visibilitychange", refreshAreasWhenVisible);
      controller.abort();
    };
  }, [session?.user?.role, status]);

  useEffect(() => {
    if (status !== "authenticated" || session?.user?.role !== "customer") return;
    if (formData.pickupAreaId === null || formData.dropoffAreaId === null) {
      return;
    }

    const controller = new AbortController();
    const pairKey = `${formData.pickupAreaId}:${formData.dropoffAreaId}`;

    async function loadFareQuote() {
      try {
        const query = new URLSearchParams({
          pickupAreaId: String(formData.pickupAreaId),
          dropoffAreaId: String(formData.dropoffAreaId),
        });
        const response = await fetch(`/api/area-fares?${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const serverError =
            typeof result === "object" &&
            result !== null &&
            "error" in result &&
            typeof result.error === "string"
              ? result.error
              : null;
          if (!controller.signal.aborted) {
            setFareQuote({
              pairKey,
              status: "unavailable",
              message:
                serverError ??
                (response.status >= 500
                  ? "تعذر التحقق من سعر المشوار حاليًا. حاول مرة أخرى."
                  : "تعذر تحميل سعر المشوار. تحقق من حسابك وحاول مرة أخرى."),
            });
          }
          return;
        }

        if (typeof result !== "object" || result === null) {
          if (!controller.signal.aborted) {
            setFareQuote({
              pairKey,
              status: "unavailable",
              message: "تعذر التحقق من بيانات السعر حاليًا. حاول مرة أخرى.",
            });
          }
          return;
        }

        if (
          "available" in result &&
          result.available === true &&
          "priceEgp" in result &&
          typeof result.priceEgp === "string"
        ) {
          if (!controller.signal.aborted) {
            setFareQuote({ pairKey, status: "available", priceEgp: result.priceEgp });
          }
          return;
        }

        const message =
          "message" in result && typeof result.message === "string"
            ? result.message
            : "سعر المشوار غير متاح حاليًا.";
        if (!controller.signal.aborted) {
          setFareQuote({ pairKey, status: "unavailable", message });
        }
      } catch {
        if (!controller.signal.aborted) {
          setFareQuote({
            pairKey,
            status: "unavailable",
            message: "تعذر الاتصال بخدمة الأسعار حاليًا. حاول مرة أخرى.",
          });
        }
      }
    }

    void loadFareQuote();
    return () => controller.abort();
  }, [formData.pickupAreaId, formData.dropoffAreaId, session?.user?.role, status]);

  function setAreaSearch(kind: LocationKind, value: string) {
    setAreaSearchState(kind, value);
    setFormData((current) =>
      kind === "pickup"
        ? { ...current, pickupAreaId: null }
        : { ...current, dropoffAreaId: null },
    );
    setFormError("");
  }

  function setAreaSearchState(kind: LocationKind, value: string) {
    setAreaSearches((current) => ({ ...current, [kind]: value }));
  }

  function chooseArea(kind: LocationKind, area: Area) {
    locationRequestId.current[kind] += 1;
    setLocating((current) => (current === kind ? null : current));
    setFareQuote(null);
    setFormData((current) =>
      kind === "pickup"
        ? { ...current, pickupAreaId: area.id }
        : { ...current, dropoffAreaId: area.id },
    );
    setAreaSearchState(kind, area.nameAr);
    setOpenAreaPicker(null);
    setFormError("");
  }

  function getLocation(kind: LocationKind) {
    if (!navigator.geolocation) {
      locationRequestId.current[kind] += 1;
      setLocating((current) => (current === kind ? null : current));
      setFormData((current) =>
        kind === "pickup"
          ? { ...current, pickupLat: null, pickupLng: null }
          : { ...current, dropoffLat: null, dropoffLng: null },
      );
      setFormError("المتصفح لا يدعم تحديد الموقع. اختر منطقة من القائمة.");
      return;
    }

    const requestId = locationRequestId.current[kind] + 1;
    locationRequestId.current[kind] = requestId;
    setLocating(kind);
    const currentAreaId =
      kind === "pickup" ? formData.pickupAreaId : formData.dropoffAreaId;
    if (currentAreaId === null) setAreaSearchState(kind, "");
    setOpenAreaPicker(null);
    setFormData((current) =>
      kind === "pickup"
        ? {
            ...current,
            pickupLat: null,
            pickupLng: null,
          }
        : {
            ...current,
            dropoffLat: null,
            dropoffLng: null,
          },
    );
    setFormError("");

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (locationRequestId.current[kind] !== requestId) return;
        setFormData((current) =>
          kind === "pickup"
            ? {
                ...current,
                pickupLat: coords.latitude,
                pickupLng: coords.longitude,
              }
            : {
                ...current,
                dropoffLat: coords.latitude,
                dropoffLng: coords.longitude,
              },
        );
        setLocating(null);
      },
      (error) => {
        if (locationRequestId.current[kind] !== requestId) return;
        const message =
          error.code === error.PERMISSION_DENIED
            ? "يرجى السماح للمتصفح بالوصول إلى موقعك."
            : error.code === error.TIMEOUT
              ? "انتهت مهلة تحديد الموقع، حاول مرة أخرى."
              : "تعذر تحديد موقعك. يمكنك اختيار منطقة من القائمة.";
        setFormError(message);
        setLocating(null);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (locating !== null) {
      setFormError("انتظر حتى يكتمل تحديد الموقع أو اختر المنطقة فقط.");
      return;
    }

    if (formData.pickupAreaId === null || formData.dropoffAreaId === null) {
      setFormError(
        "اختر منطقة الاستلام ومنطقة التسليم لحساب سعر المشوار، حتى عند استخدام GPS.",
      );
      return;
    }
    if (!currentFareQuote || currentFareQuote.status !== "available") {
      setFormError(
        currentFareQuote?.status === "unavailable"
          ? currentFareQuote.message
          : "جارٍ التحقق من السعر المعتمد. انتظر قليلًا ثم حاول مرة أخرى.",
      );
      return;
    }

    const expectedFarePriceEgp = currentFareQuote.priceEgp;
    setIsSubmitting(true);
    try {
      const requestFingerprint = JSON.stringify({ ...formData, expectedFarePriceEgp });
      const storedValue = localStorage.getItem(idempotencyStorageKey);
      let storedRequest: { fingerprint: string; key: string } | null = null;
      if (storedValue) {
        try {
          const parsed: unknown = JSON.parse(storedValue);
          if (
            typeof parsed === "object" &&
            parsed !== null &&
            "fingerprint" in parsed &&
            typeof parsed.fingerprint === "string" &&
            "key" in parsed &&
            typeof parsed.key === "string" &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
              parsed.key,
            )
          ) {
            storedRequest = { fingerprint: parsed.fingerprint, key: parsed.key };
          }
        } catch {
          localStorage.removeItem(idempotencyStorageKey);
        }
      }

      const idempotencyKey =
        storedRequest?.fingerprint === requestFingerprint
          ? storedRequest.key
          : crypto.randomUUID();
      localStorage.setItem(
        idempotencyStorageKey,
        JSON.stringify({ fingerprint: requestFingerprint, key: idempotencyKey }),
      );

      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ ...formData, expectedFarePriceEgp }),
      });

      if (response.ok) {
        const result: unknown = await response.json();
        if (
          typeof result !== "object" ||
          result === null ||
          !("orderNumber" in result) ||
          typeof result.orderNumber !== "string"
        ) {
          throw new Error("تم حفظ الطلب لكن تعذر قراءة رقم الطلب لمتابعته.");
        }

        const latestValue = localStorage.getItem(idempotencyStorageKey);
        if (latestValue) {
          try {
            const latest: unknown = JSON.parse(latestValue);
            if (
              typeof latest === "object" &&
              latest !== null &&
              "key" in latest &&
              latest.key === idempotencyKey
            ) {
              localStorage.removeItem(idempotencyStorageKey);
            }
          } catch {
            localStorage.removeItem(idempotencyStorageKey);
          }
        }
        const notificationWarning =
          "notificationWarning" in result &&
          typeof result.notificationWarning === "string" &&
          result.notificationWarning.length > 0;
        router.push(
          `/track-order?orderNumber=${encodeURIComponent(result.orderNumber)}&created=1${
            notificationWarning ? "&notificationWarning=1" : ""
          }`,
        );
      } else {
        const result: unknown = await response.json();
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "حاول مرة أخرى.";
        if (
          response.status === 409 &&
          typeof result === "object" &&
          result !== null &&
          "code" in result &&
          result.code === "FARE_CHANGED" &&
          "priceEgp" in result &&
          typeof result.priceEgp === "string" &&
          farePairKey !== null
        ) {
          setFareQuote({
            pairKey: farePairKey,
            status: "available",
            priceEgp: result.priceEgp,
          });
        }
        if (
          response.status === 409 &&
          typeof result === "object" &&
          result !== null &&
          "code" in result &&
          result.code === "FARE_UNAVAILABLE" &&
          farePairKey !== null
        ) {
          setFareQuote({
            pairKey: farePairKey,
            status: "unavailable",
            message,
          });
        }
        if (
          response.status === 409 &&
          typeof result === "object" &&
          result !== null &&
          "code" in result &&
          result.code === "PROFILE_INCOMPLETE"
        ) {
          router.replace("/complete-profile");
          return;
        }
        setFormError(`حدث خطأ: ${message}`);
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "حدث خطأ في الاتصال.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function renderLocationCard(kind: LocationKind) {
    const isPickup = kind === "pickup";
    const title = isPickup ? "مكان الاستلام" : "مكان التسليم";
    const locationAreaId = isPickup ? formData.pickupAreaId : formData.dropoffAreaId;
    const locationArea = areas.find((area) => area.id === locationAreaId) ?? null;
    const locationDetails = isPickup ? formData.pickupDetails : formData.dropoffDetails;
    const latitude = isPickup ? formData.pickupLat : formData.dropoffLat;
    const longitude = isPickup ? formData.pickupLng : formData.dropoffLng;
    const gpsSelected = isPickup ? pickupGpsSelected : dropoffGpsSelected;
    const locationSelected = isPickup ? pickupSelected : dropoffSelected;
    const gpsAreaMissing = gpsSelected && !locationArea;
    const query = areaSearch[kind];
    const isOpen = openAreaPicker === kind;
    const filteredAreas = areas.filter((area) =>
      normalizeSearch(area.nameAr).includes(normalizeSearch(query)),
    );
    const inputId = `${kind}-area`;
    const listId = `${kind}-area-options`;

    return (
      <section
        aria-labelledby={`${kind}-heading`}
        className="rounded-[1.65rem] border border-teal-100 bg-white p-3 shadow-[0_12px_30px_rgba(8,108,102,0.12)] sm:p-5"
      >
        <div className="mb-3 flex justify-end">
          <h2
            id={`${kind}-heading`}
            className="flex min-h-14 items-center gap-3 rounded-full bg-gradient-to-l from-[#006b64] to-[#008c81] px-5 text-lg font-extrabold text-white shadow-md sm:px-7 sm:text-2xl"
          >
            {isPickup ? (
              <PinIcon className="h-7 w-7 shrink-0" />
            ) : (
              <svg aria-hidden="true" className="h-7 w-7 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                <path d="M3 11.2 12 3l9 8.2v9.3a.5.5 0 0 1-.5.5h-5.3v-6.2H8.8V21H3.5a.5.5 0 0 1-.5-.5v-9.3Z" />
              </svg>
            )}
            {title}
          </h2>
        </div>

        <div className="rounded-[1.4rem] border-2 border-slate-200 p-3 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <PinIcon className="mt-1 h-8 w-8 shrink-0 text-teal-700" />
              <div>
                <h3 className="text-base font-extrabold text-slate-900 sm:text-xl">
                  اختيار منطقة من القائمة
                </h3>
                <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                  اختر المنطقة التي تريد {isPickup ? "الاستلام" : "التسليم"} منها
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-gradient-to-l from-teal-700 to-teal-600 px-3 py-1 text-xs font-bold text-white sm:px-4 sm:text-sm">
              اختيار المنطقة
            </span>
          </div>

          <div className="relative">
            <div
              className={`relative flex min-h-14 items-center rounded-2xl border-2 transition ${
                locationArea
                  ? "border-emerald-500 bg-emerald-50/70"
                  : "border-slate-300 bg-white focus-within:border-teal-500"
              }`}
            >
              <PinIcon
                className={`absolute right-4 h-5 w-5 ${
                  locationArea ? "text-emerald-600" : "text-slate-400"
                }`}
              />
              <input
                id={inputId}
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={isOpen}
                aria-controls={listId}
                aria-required="true"
                aria-invalid={gpsAreaMissing}
                aria-describedby={gpsAreaMissing ? `${kind}-area-error` : undefined}
                aria-label={`ابحث عن منطقة ${isPickup ? "الاستلام" : "التسليم"}`}
                autoComplete="off"
                value={query}
                disabled={isLoadingAreas}
                placeholder="اختار منطقة من مناطق السويس"
                onFocus={() => setOpenAreaPicker(kind)}
                onBlur={() => window.setTimeout(() => setOpenAreaPicker(null), 120)}
                onChange={(event) => {
                  setAreaSearch(kind, event.target.value);
                  setOpenAreaPicker(kind);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setOpenAreaPicker(null);
                  if (event.key === "Enter" && filteredAreas.length === 1 && isOpen) {
                    event.preventDefault();
                    chooseArea(kind, filteredAreas[0]);
                  }
                }}
                className="h-12 w-full min-w-0 bg-transparent py-2 pe-12 ps-12 text-sm font-semibold text-slate-800 outline-none placeholder:font-medium placeholder:text-slate-500 sm:text-base"
              />
              {locationArea && (
                <span className="absolute left-11 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <CheckIcon className="h-4 w-4" />
                </span>
              )}
              <button
                type="button"
                aria-label={isOpen ? "إغلاق قائمة المناطق" : "عرض المناطق"}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setOpenAreaPicker(isOpen ? null : kind)}
                className="absolute left-3 flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-teal-50"
              >
                <ChevronDownIcon className={`h-5 w-5 transition ${isOpen ? "rotate-180" : ""}`} />
              </button>
            </div>

            {isOpen && (
              <div
                id={listId}
                role="listbox"
                aria-label={`المناطق المتاحة لـ${title}`}
                className="absolute inset-x-0 top-full z-30 mt-2 max-h-56 overflow-y-auto rounded-2xl border border-teal-100 bg-white p-2 shadow-xl"
              >
                {areasError ? (
                  <p className="px-3 py-4 text-sm text-red-700">{areasError}</p>
                ) : filteredAreas.length > 0 ? (
                  filteredAreas.map((area) => {
                    const selected = locationAreaId === area.id;
                    return (
                      <button
                        key={area.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => chooseArea(kind, area)}
                        className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-right text-sm font-semibold transition ${
                          selected
                            ? "bg-emerald-50 text-emerald-800"
                            : "text-slate-700 hover:bg-teal-50"
                        }`}
                      >
                        <span>{area.nameAr}</span>
                        {selected && <CheckIcon className="h-5 w-5 text-emerald-600" />}
                      </button>
                    );
                  })
                ) : (
                  <p className="px-3 py-4 text-sm text-slate-500">
                    {isLoadingAreas
                      ? "جاري تحميل المناطق..."
                      : areas.length === 0
                        ? "لا توجد مناطق متاحة حاليًا بمحافظة السويس."
                        : "لا توجد منطقة بهذا الاسم."}
                  </p>
                )}
              </div>
            )}
          </div>


          {gpsAreaMissing && (
            <p
              id={`${kind}-area-error`}
              role="alert"
              className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-center text-sm font-bold text-red-800"
            >
              حدد المنطقة اللي المندوب هيجيلك فيها.
            </p>
          )}

          <div className="relative my-4 flex items-center justify-center sm:my-5">
            <span className="h-px flex-1 bg-orange-400" />
            <span className="z-10 -mx-1 flex h-11 min-w-16 items-center justify-center rounded-full bg-gradient-to-b from-amber-400 to-orange-500 px-4 text-lg font-extrabold text-white shadow-md">
              GPS اختياري
            </span>
            <span className="h-px flex-1 bg-orange-400" />
          </div>

          <button
            type="button"
            aria-pressed={gpsSelected}
            disabled={
              (locating !== null && locating !== kind) ||
              (kind === "pickup" && dropoffGpsSelected) ||
              (kind === "dropoff" && pickupGpsSelected)
            }
            onClick={() => getLocation(kind)}
            className={`flex min-h-[92px] w-full items-center gap-3 rounded-2xl border-2 px-3 py-3 text-right transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:min-h-[100px] sm:px-5 ${
              gpsSelected
                ? "border-emerald-500 bg-emerald-50/80 text-teal-900 ring-2 ring-emerald-100"
                : locating === kind
                  ? "border-teal-500 bg-teal-50 text-teal-900"
                  : "border-teal-500 bg-gradient-to-l from-[#e7fbf6] to-[#f3fffd] text-slate-900 hover:bg-teal-50"
            } disabled:cursor-not-allowed disabled:opacity-70`}
          >
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                gpsSelected
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-teal-600 text-transparent"
              }`}
            >
              {gpsSelected && <CheckIcon className="h-5 w-5" />}
            </span>
            <span className="min-w-0 flex-1 text-center">
              <span className="flex items-center justify-center gap-2 text-base font-extrabold sm:text-xl">
                <CrosshairIcon className="h-9 w-9 shrink-0 text-teal-700 sm:h-10 sm:w-10" />
                {locating === kind ? "جاري تحديد موقعك..." : "تحديد موقعي GPS"}
              </span>
              {gpsSelected && latitude !== null && longitude !== null ? (
                <>
                  <span className="mt-1 block text-xs font-semibold text-emerald-800" dir="ltr">
                    {latitude.toFixed(5)}, {longitude.toFixed(5)}
                  </span>
                  <span className="mt-1 block text-xs font-bold text-emerald-900 sm:text-sm">
                    {locationArea
                      ? `المنطقة المحتسبة: ${locationArea.nameAr}`
                      : "تم تحديد الموقع؛ اختر المنطقة من القائمة"}
                  </span>
                </>
              ) : (
                <span className="mt-1 block text-xs text-slate-600 sm:text-sm">
                  GPS اختياري؛ إذا استخدمته، اختر المنطقة أيضًا
                </span>
              )}
            </span>
            <span className="w-5 shrink-0" aria-hidden="true" />
          </button>

          {gpsSelected && (
            <button
              type="button"
              onClick={() => {
                locationRequestId.current[kind] += 1;
                setFormData((current) =>
                  kind === "pickup"
                    ? { ...current, pickupLat: null, pickupLng: null }
                    : { ...current, dropoffLat: null, dropoffLng: null },
                );
                setAreaSearchState(kind, locationArea?.nameAr ?? "");
                setFormError("");
              }}
              className="mt-2 min-h-10 w-full rounded-xl px-3 text-sm font-bold text-teal-800 underline decoration-teal-500 underline-offset-4 hover:bg-teal-50"
            >
              استخدام المنطقة فقط دون GPS
            </button>
          )}

          <label className="mt-4 block text-sm font-bold text-slate-700">
            تفاصيل العنوان <span className="font-medium text-slate-500">(اختياري)</span>
            <input
              type="text"
              maxLength={300}
              value={locationDetails}
              onChange={(event) =>
                setFormData((current) =>
                  isPickup
                    ? { ...current, pickupDetails: event.target.value }
                    : { ...current, dropoffDetails: event.target.value },
                )
              }
              placeholder="الشارع، رقم المبنى، أو علامة مميزة"
              className="mt-2 min-h-12 w-full rounded-xl border-2 border-slate-200 bg-white px-4 text-sm font-medium outline-none transition placeholder:text-slate-500 focus:border-teal-500 sm:text-base"
            />
          </label>

          <p
            className={`flex items-center justify-center gap-2 pt-1 text-center text-xs font-bold sm:text-sm ${
              locationSelected ? "text-emerald-800" : "text-teal-900"
            }`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <CheckIcon className="h-4 w-4" />
            </span>
            اختر المنطقة، ويمكنك إضافة GPS للموقع الفعلي
          </p>
        </div>
      </section>
    );
  }

  if (status !== "authenticated" || session?.user?.role !== "customer") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#effbfa] p-6 text-teal-900">
        <p className="rounded-2xl bg-white px-6 py-4 font-bold shadow-lg">جاري تجهيز طلبك...</p>
      </main>
    );
  }

  return (
    <main dir="rtl" className="min-h-screen overflow-x-hidden bg-[#effbfa] px-3 pb-8 pt-0 text-slate-900 sm:px-6 sm:pt-6">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mx-auto aspect-[16/5] w-full max-w-5xl overflow-hidden rounded-b-[2rem] shadow-[0_8px_24px_rgba(0,111,105,0.12)] sm:rounded-[2rem]">
          <Image
            src="/fel-sekka-reference.png"
            alt="شعار فالسكة ومندوب التوصيل: طلبك يوصل في السكة"
            width={1024}
            height={1536}
            priority
            sizes="(max-width: 640px) 100vw, 1024px"
            className="h-full w-full object-cover object-top"
          />
        </header>

        <div className="mx-auto mt-5 w-full max-w-[920px] space-y-5 sm:mt-7 sm:space-y-6">
          <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
            {areasError && (
              <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {areasError}
              </p>
            )}
            {renderLocationCard("pickup")}
            {renderLocationCard("dropoff")}

            <section
              aria-live="polite"
              className="rounded-2xl border border-teal-200 bg-white p-4 text-center shadow-sm sm:p-5"
            >
              <h2 className="font-extrabold text-teal-900">سعر المشوار بين المنطقتين</h2>
              {formData.pickupAreaId !== null && formData.dropoffAreaId !== null && (
                <p className="mt-1 text-sm font-semibold text-slate-600">
                  الاستلام: {areas.find((area) => area.id === formData.pickupAreaId)?.nameAr}
                  {" | "}
                  التسليم: {areas.find((area) => area.id === formData.dropoffAreaId)?.nameAr}
                </p>
              )}
              {formData.pickupAreaId === null || formData.dropoffAreaId === null ? (
                <p className="mt-2 text-sm text-slate-600">
                  اختر منطقة الاستلام ومنطقة التسليم لعرض السعر المعتمد.
                </p>
              ) : currentFareQuote?.status === "available" ? (
                <p className="mt-2 text-xl font-extrabold text-emerald-800">
                  {currentFareQuote.priceEgp} جنيه
                </p>
              ) : currentFareQuote?.status === "unavailable" ? (
                <p role="status" className="mt-2 text-sm font-bold text-amber-800">
                  {currentFareQuote.message}
                </p>
              ) : (
                <p role="status" className="mt-2 text-sm font-semibold text-slate-600">
                  جاري التسعير...
                </p>
              )}
            </section>

            <section className="rounded-[1.65rem] border border-teal-100 bg-white p-4 shadow-[0_12px_30px_rgba(8,108,102,0.10)] sm:p-5">
              <label htmlFor="order-details" className="mb-2 block text-base font-extrabold text-teal-900 sm:text-lg">
                ملاحظات إضافية <span className="text-sm font-medium text-slate-500">(اختياري)</span>
              </label>
              <textarea
                id="order-details"
                maxLength={2000}
                rows={3}
                placeholder="اكتب أي تفاصيل تساعد المندوب في الوصول إليك..."
                value={formData.orderDetails}
                onChange={(event) =>
                  setFormData((current) => ({ ...current, orderDetails: event.target.value }))
                }
                className="w-full resize-y rounded-2xl border-2 border-slate-200 bg-white p-4 text-sm leading-7 text-slate-800 outline-none transition placeholder:text-slate-500 focus:border-teal-500 sm:text-base"
              />
            </section>

            {formError && (
              <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={
                isSubmitting ||
                locating !== null ||
                !pickupSelected ||
                !dropoffSelected ||
                formData.pickupAreaId === null ||
                formData.dropoffAreaId === null ||
                currentFareQuote?.status !== "available"
              }
              className="group flex min-h-[66px] w-full items-center justify-center gap-3 rounded-full bg-gradient-to-b from-[#ffb000] via-[#ff8b00] to-[#ff6500] px-6 text-xl font-extrabold text-white shadow-[0_7px_0_#c94d00,0_14px_24px_rgba(239,102,0,0.24)] transition hover:-translate-y-0.5 hover:shadow-[0_9px_0_#c94d00,0_18px_28px_rgba(239,102,0,0.28)] active:translate-y-1 active:shadow-[0_3px_0_#c94d00] disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 sm:min-h-[76px] sm:text-2xl"
            >
              {isSubmitting ? (
                <>
                  <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  جاري إنشاء الطلب...
                </>
              ) : (
                <>
                  إنشاء الطلب
                  <SendIcon className="h-7 w-7 transition group-hover:-translate-x-1" />
                </>
              )}
            </button>
          </form>

          <footer className="rounded-2xl border-y border-teal-200 bg-white/85 px-2 py-4 shadow-sm sm:px-5">
            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-teal-200">
              <div className="flex flex-col items-center justify-center gap-1 px-2 text-center text-[11px] font-bold leading-5 text-slate-800 sm:flex-row sm:gap-2 sm:text-sm">
                <svg aria-hidden="true" className="h-7 w-7 shrink-0 text-teal-600" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M13 2 4 13h6l-1 9 11-13h-7l1-7Z" />
                </svg>
                <span>سرعة في التوصيل</span>
              </div>
              <div className="flex flex-col items-center justify-center gap-1 px-2 text-center text-[11px] font-bold leading-5 text-slate-800 sm:flex-row sm:gap-2 sm:text-sm">
                <svg aria-hidden="true" className="h-7 w-7 shrink-0 text-teal-700" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2 3.5 5.5v5.8c0 5.2 3.6 9.1 8.5 10.7 4.9-1.6 8.5-5.5 8.5-10.7V5.5L12 2Zm-1.1 13.8-3.2-3.2 1.5-1.5 1.7 1.7 3.9-4 1.5 1.5-5.4 5.5Z" />
                </svg>
                <span>أمان وموثوقية</span>
              </div>
              <div className="flex flex-col items-center justify-center gap-1 px-2 text-center text-[11px] font-bold leading-5 text-slate-800 sm:flex-row sm:gap-2 sm:text-sm">
                <svg aria-hidden="true" className="h-7 w-7 shrink-0 text-teal-600" viewBox="0 0 24 24" fill="none">
                  <path d="M3 12a9 9 0 0 1 18 0v5a2 2 0 0 1-2 2h-2v-7h4M3 12v5a2 2 0 0 0 2 2h2v-7H3Zm7 7h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>متابعة لحظية للطلب</span>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </main>
  );
}