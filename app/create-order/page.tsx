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
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="10" r="2.5" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function CrosshairIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 40 40" fill="none">
      <circle cx="20" cy="20" r="10" stroke="currentColor" strokeWidth="3" />
      <circle cx="20" cy="20" r="3" fill="currentColor" />
      <path d="M20 2v7m0 22v7M2 20h7m22 0h7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
      <path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronDownIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
      <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function XIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
      <path d="M6 18L18 6M6 6l12 12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SendIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
      <path d="m21 3-7.2 18-3.6-7.2L3 10.2 21 3Zm0 0L10.2 13.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function normalizeSearch(value: string) {
  return value.toLocaleLowerCase("ar").replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "").trim();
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
  const currentFareQuote = farePairKey !== null && fareQuote?.pairKey === farePairKey ? fareQuote : null;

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
        const response = await fetch(`/areas?${query.toString()}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("تعذر تحميل المناطق. حاول تحديث الصفحة.");
        const data: unknown = await response.json();
        if (!Array.isArray(data) || !data.every((area): area is Area => typeof area === "object" && area !== null && "id" in area && typeof area.id === "number" && "nameAr" in area && typeof area.nameAr === "string" && "areaReferencePriceEgp" in area && (area.areaReferencePriceEgp === null || typeof area.areaReferencePriceEgp === "number"))) {
          throw new Error("تعذر قراءة قائمة المناطق.");
        }
        setAreas(data);
        setAreasError("");
      } catch (error) {
        if (!controller.signal.aborted) setAreasError(error instanceof Error ? error.message : "تعذر تحميل المناطق.");
      } finally {
        if (!controller.signal.aborted) setIsLoadingAreas(false);
      }
    }
    function refreshAreasWhenVisible() { if (document.visibilityState === "visible") void loadAreas(); }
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
    if (formData.pickupAreaId === null || formData.dropoffAreaId === null) return;
    const controller = new AbortController();
    const pairKey = `${formData.pickupAreaId}:${formData.dropoffAreaId}`;
    async function loadFareQuote() {
      try {
        const query = new URLSearchParams({ pickupAreaId: String(formData.pickupAreaId), dropoffAreaId: String(formData.dropoffAreaId) });
        const response = await fetch(`/api/area-fares?${query}`, { cache: "no-store", signal: controller.signal });
        const result: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const serverError = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : null;
          if (!controller.signal.aborted) setFareQuote({ pairKey, status: "unavailable", message: serverError ?? (response.status >= 500 ? "تعذر التحقق من سعر المشوار حاليًا. حاول مرة أخرى." : "تعذر تحميل سعر المشوار. تحقق من حسابك وحاول مرة أخرى.") });
          return;
        }
        if (typeof result !== "object" || result === null) {
          if (!controller.signal.aborted) setFareQuote({ pairKey, status: "unavailable", message: "تعذر التحقق من بيانات السعر حاليًا. حاول مرة أخرى." });
          return;
        }
        if ("available" in result && result.available === true && "priceEgp" in result && typeof result.priceEgp === "string") {
          if (!controller.signal.aborted) setFareQuote({ pairKey, status: "available", priceEgp: result.priceEgp });
          return;
        }
        const message = "message" in result && typeof result.message === "string" ? result.message : "سعر المشوار غير متاح حاليًا.";
        if (!controller.signal.aborted) setFareQuote({ pairKey, status: "unavailable", message });
      } catch {
        if (!controller.signal.aborted) setFareQuote({ pairKey, status: "unavailable", message: "تعذر الاتصال بخدمة الأسعار حاليًا. حاول مرة أخرى." });
      }
    }
    void loadFareQuote();
    return () => controller.abort();
  }, [formData.pickupAreaId, formData.dropoffAreaId, session?.user?.role, status]);

  function setAreaSearch(kind: LocationKind, value: string) {
    setAreaSearchState(kind, value);
    setFormData((current) => kind === "pickup" ? { ...current, pickupAreaId: null } : { ...current, dropoffAreaId: null });
    setFormError("");
  }
  function setAreaSearchState(kind: LocationKind, value: string) { setAreaSearches((current) => ({ ...current, [kind]: value })); }
  
  function chooseArea(kind: LocationKind, area: Area) {
    locationRequestId.current[kind] += 1;
    setLocating((current) => (current === kind ? null : current));
    setFareQuote(null);
    setFormData((current) => kind === "pickup" ? { ...current, pickupAreaId: area.id } : { ...current, dropoffAreaId: area.id });
    setAreaSearchState(kind, area.nameAr);
    setOpenAreaPicker(null);
    setFormError("");
  }

  function clearArea(kind: LocationKind) {
    locationRequestId.current[kind] += 1;
    setFormData((current) =>
      kind === "pickup"
        ? { ...current, pickupAreaId: null, pickupLat: null, pickupLng: null }
        : { ...current, dropoffAreaId: null, dropoffLat: null, dropoffLng: null }
    );
    setAreaSearchState(kind, "");
    setFareQuote(null);
    setFormError("");
  }

  function getLocation(kind: LocationKind) {
    if (!navigator.geolocation) {
      setFormError("المتصفح لا يدعم تحديد الموقع. اختر منطقة من القائمة.");
      return;
    }
    const requestId = locationRequestId.current[kind] + 1;
    locationRequestId.current[kind] = requestId;
    setLocating(kind);
    const currentAreaId = kind === "pickup" ? formData.pickupAreaId : formData.dropoffAreaId;
    if (currentAreaId === null) setAreaSearchState(kind, "");
    setOpenAreaPicker(null);
    setFormData((current) => kind === "pickup" ? { ...current, pickupLat: null, pickupLng: null } : { ...current, dropoffLat: null, dropoffLng: null });
    setFormError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (locationRequestId.current[kind] !== requestId) return;
        setFormData((current) => kind === "pickup" ? { ...current, pickupLat: coords.latitude, pickupLng: coords.longitude } : { ...current, dropoffLat: coords.latitude, dropoffLng: coords.longitude });
        setLocating(null);
      },
      (error) => {
        if (locationRequestId.current[kind] !== requestId) return;
        const message = error.code === error.PERMISSION_DENIED ? "يرجى السماح للمتصفح بالوصول إلى موقعك." : error.code === error.TIMEOUT ? "انتهت مهلة تحديد الموقع، حاول مرة أخرى." : "تعذر تحديد موقعك. يمكنك اختيار منطقة من القائمة.";
        setFormError(message);
        setLocating(null);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (locating !== null) { setFormError("انتظر حتى يكتمل تحديد الموقع أو اختر المنطقة فقط."); return; }
    if (formData.pickupAreaId === null || formData.dropoffAreaId === null) { setFormError("اختر منطقة الاستلام ومنطقة التسليم."); return; }
    if (!currentFareQuote || currentFareQuote.status !== "available") { setFormError(currentFareQuote?.status === "unavailable" ? currentFareQuote.message : "جارٍ التحقق من السعر المعتمد."); return; }

    const expectedFarePriceEgp = currentFareQuote.priceEgp;
    setIsSubmitting(true);
    try {
      const requestFingerprint = JSON.stringify({ ...formData, expectedFarePriceEgp });
      const storedValue = localStorage.getItem(idempotencyStorageKey);
      let storedRequest: { fingerprint: string; key: string } | null = null;
      if (storedValue) {
        try {
          const parsed: unknown = JSON.parse(storedValue);
          if (typeof parsed === "object" && parsed !== null && "fingerprint" in parsed && typeof parsed.fingerprint === "string" && "key" in parsed && typeof parsed.key === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parsed.key)) {
            storedRequest = { fingerprint: parsed.fingerprint, key: parsed.key };
          }
        } catch { localStorage.removeItem(idempotencyStorageKey); }
      }
      const idempotencyKey = storedRequest?.fingerprint === requestFingerprint ? storedRequest.key : crypto.randomUUID();
      localStorage.setItem(idempotencyStorageKey, JSON.stringify({ fingerprint: requestFingerprint, key: idempotencyKey }));

      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ ...formData, expectedFarePriceEgp }),
      });

      if (response.ok) {
        const result: unknown = await response.json();
        if (typeof result !== "object" || result === null || !("orderNumber" in result) || typeof result.orderNumber !== "string") throw new Error("تم حفظ الطلب لكن تعذر قراءة رقم الطلب.");
        const latestValue = localStorage.getItem(idempotencyStorageKey);
        if (latestValue) { try { const latest: unknown = JSON.parse(latestValue); if (typeof latest === "object" && latest !== null && "key" in latest && latest.key === idempotencyKey) localStorage.removeItem(idempotencyStorageKey); } catch { localStorage.removeItem(idempotencyStorageKey); } }
        const notificationWarning = "notificationWarning" in result && typeof result.notificationWarning === "string" && result.notificationWarning.length > 0;
        router.push(`/track-order?orderNumber=${encodeURIComponent(result.orderNumber)}&created=1${notificationWarning ? "&notificationWarning=1" : ""}`);
      } else {
        const result: unknown = await response.json();
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "حاول مرة أخرى.";
        if (response.status === 409 && typeof result === "object" && result !== null && "code" in result && result.code === "FARE_CHANGED" && "priceEgp" in result && typeof result.priceEgp === "string" && farePairKey !== null) setFareQuote({ pairKey: farePairKey, status: "available", priceEgp: result.priceEgp });
        if (response.status === 409 && typeof result === "object" && result !== null && "code" in result && result.code === "FARE_UNAVAILABLE" && farePairKey !== null) setFareQuote({ pairKey: farePairKey, status: "unavailable", message });
        if (response.status === 409 && typeof result === "object" && result !== null && "code" in result && result.code === "PROFILE_INCOMPLETE") { router.replace("/complete-profile"); return; }
        setFormError(`حدث خطأ: ${message}`);
      }
    } catch (error) { setFormError(error instanceof Error ? error.message : "حدث خطأ في الاتصال."); } finally { setIsSubmitting(false); }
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
    const gpsAreaMissing = gpsSelected && !locationArea;
    const query = areaSearch[kind];
    const isOpen = openAreaPicker === kind;
    const filteredAreas = areas.filter((area) => normalizeSearch(area.nameAr).includes(normalizeSearch(query)));
    const inputId = `${kind}-area`;
    const listId = `${kind}-area-options`;

    return (
      <section aria-labelledby={`${kind}-heading`} className="rounded-2xl border border-teal-100 bg-white p-3 shadow-sm">
        <div className="mb-2 flex justify-end">
          <h2 id={`${kind}-heading`} className="flex items-center gap-2 rounded-full bg-gradient-to-l from-[#006b64] to-[#008c81] px-4 py-2 text-sm font-bold text-white shadow-sm">
            {isPickup ? <PinIcon className="h-5 w-5" /> : <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor"><path d="M3 11.2 12 3l9 8.2v9.3a.5.5 0 0 1-.5.5h-5.3v-6.2H8.8V21H3.5a.5.5 0 0 1-.5-.5v-9.3Z" /></svg>}
            {title}
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 p-3">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <PinIcon className="mt-0.5 h-6 w-6 text-teal-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">اختيار منطقة من القائمة</h3>
                <p className="text-xs text-slate-500">اختر المنطقة التي تريد {isPickup ? "الاستلام" : "التسليم"} منها</p>
              </div>
            </div>
            <span className="rounded-full bg-teal-50 px-2 py-1 text-[10px] font-bold text-teal-700">اختيار المنطقة</span>
          </div>

          <div className="relative">
            <div className={`relative flex items-center rounded-xl border-2 transition ${locationArea ? "border-emerald-500 bg-emerald-50/50" : "border-slate-300 bg-white focus-within:border-teal-500"}`}>
              <PinIcon className={`absolute right-3 h-4 w-4 ${locationArea ? "text-emerald-600" : "text-slate-400"}`} />
              <input
                id={inputId}
                type="text"
                role="combobox"
                value={query}
                disabled={isLoadingAreas}
                placeholder="اختار منطقة"
                onFocus={() => setOpenAreaPicker(kind)}
                onBlur={() => window.setTimeout(() => setOpenAreaPicker(null), 120)}
                onChange={(event) => { setAreaSearch(kind, event.target.value); setOpenAreaPicker(kind); }}
                onKeyDown={(event) => { if (event.key === "Escape") setOpenAreaPicker(null); if (event.key === "Enter" && filteredAreas.length === 1 && isOpen) { event.preventDefault(); chooseArea(kind, filteredAreas[0]); } }}
                className="h-10 w-full min-w-0 bg-transparent py-1 pe-16 ps-9 text-sm font-semibold outline-none placeholder:text-slate-400"
              />
              
              {locationArea && (
                <button
                  type="button"
                  aria-label="مسح الاختيار"
                  onClick={() => clearArea(kind)}
                  className="absolute left-10 flex h-5 w-5 items-center justify-center rounded-full text-red-500 hover:bg-red-50 transition"
                >
                  <XIcon className="h-3 w-3" />
                </button>
              )}
              
              <button type="button" onClick={() => setOpenAreaPicker(isOpen ? null : kind)} className="absolute left-2 flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-teal-50"><ChevronDownIcon className={`h-4 w-4 transition ${isOpen ? "rotate-180" : ""}`} /></button>
            </div>
            {isOpen && (
              <div id={listId} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-48 overflow-y-auto rounded-xl border border-teal-100 bg-white p-1 shadow-lg">
                {areasError ? <p className="p-3 text-xs text-red-700">{areasError}</p> : filteredAreas.length > 0 ? (
                  filteredAreas.map((area) => {
                    const selected = locationAreaId === area.id;
                    return <button key={area.id} type="button" role="option" aria-selected={selected} onMouseDown={(e) => e.preventDefault()} onClick={() => chooseArea(kind, area)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-right text-xs font-semibold transition ${selected ? "bg-emerald-50 text-emerald-800" : "text-slate-700 hover:bg-teal-50"}`}><span>{area.nameAr}</span>{selected && <CheckIcon className="h-4 w-4 text-emerald-600" />}</button>;
                  })
                ) : <p className="p-3 text-xs text-slate-500">{isLoadingAreas ? "جاري تحميل..." : areas.length === 0 ? "لا توجد مناطق." : "لا توجد منطقة بهذا الاسم."}</p>}
              </div>
            )}
          </div>

          {gpsAreaMissing && <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800">حدد المنطقة اللي المندوب هيجيلك فيها.</p>}

          <div className="relative my-3 flex items-center justify-center">
            <span className="h-px flex-1 bg-orange-300" />
            <span className="z-10 -mx-1 flex h-7 items-center justify-center rounded-full bg-orange-400 px-3 text-xs font-bold text-white shadow-sm">GPS اختياري</span>
            <span className="h-px flex-1 bg-orange-300" />
          </div>

          <button
            type="button"
            aria-pressed={gpsSelected}
            disabled={(locating !== null && locating !== kind) || (kind === "pickup" && dropoffGpsSelected) || (kind === "dropoff" && pickupGpsSelected)}
            onClick={() => getLocation(kind)}
            className={`flex w-full items-center gap-2 rounded-xl border-2 p-2 text-right transition ${gpsSelected ? "border-emerald-500 bg-emerald-50/50" : locating === kind ? "border-teal-500 bg-teal-50" : "border-teal-100 bg-teal-50/30 hover:bg-teal-50"}`}
          >
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${gpsSelected ? "border-emerald-600 bg-emerald-600 text-white" : "border-teal-600 text-transparent"}`}>{gpsSelected && <CheckIcon className="h-3 w-3" />}</span>
            <span className="flex-1 text-center">
              <span className="flex items-center justify-center gap-1 text-sm font-bold text-teal-900"><CrosshairIcon className="h-5 w-5 text-teal-600" />{locating === kind ? "جاري تحديد موقعك..." : "تحديد موقعي GPS"}</span>
              {gpsSelected && latitude !== null && longitude !== null ? (
                <><span className="mt-0.5 block text-[10px] font-semibold text-emerald-800" dir="ltr">{latitude.toFixed(4)}, {longitude.toFixed(4)}</span><span className="mt-0.5 block text-[10px] font-bold text-emerald-900">{locationArea ? `المنطقة: ${locationArea.nameAr}` : "اختر المنطقة"}</span></>
              ) : <span className="mt-0.5 block text-[10px] text-slate-500">GPS اختياري</span>}
            </span>
          </button>

          {gpsSelected && (
            <button
              type="button"
              onClick={() => {
                locationRequestId.current[kind] += 1;
                setFormData((current) =>
                  kind === "pickup"
                    ? { ...current, pickupAreaId: null, pickupLat: null, pickupLng: null }
                    : { ...current, dropoffAreaId: null, dropoffLat: null, dropoffLng: null }
                );
                setAreaSearchState(kind, "");
                setFareQuote(null);
                setFormError("");
              }}
              className="mt-1 w-full text-xs font-bold text-teal-800 underline hover:text-teal-600"
            >
              استخدام المنطقة فقط دون GPS
            </button>
          )}

          <label className="mt-3 block text-xs font-bold text-slate-700">
            تفاصيل العنوان (اختياري)
            <input type="text" maxLength={300} value={locationDetails} onChange={(e) => setFormData((current) => isPickup ? { ...current, pickupDetails: e.target.value } : { ...current, dropoffDetails: e.target.value })} placeholder="الشارع، رقم المبنى..." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500" />
          </label>
        </div>
      </section>
    );
  }

  if (status !== "authenticated" || session?.user?.role !== "customer") {
    return <main className="flex min-h-screen items-center justify-center bg-[#effbfa] p-6 text-teal-900"><p className="rounded-2xl bg-white px-6 py-4 font-bold shadow-lg">جاري تجهيز طلبك...</p></main>;
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#effbfa] px-3 pb-6 pt-0 text-slate-900 sm:px-6 sm:pt-4">
      <div className="mx-auto w-full max-w-2xl">
        {/* صورة الهيدر (مصغرة) */}
        <header className="mx-auto h-32 w-full overflow-hidden rounded-b-2xl shadow-sm sm:rounded-xl">
          <Image src="/fel-sekka-reference.png" alt="Fel Sekka" width={1024} height={1536} priority className="h-full w-full object-cover object-top" />
        </header>

        <div className="mx-auto mt-3 space-y-3 sm:mt-4 sm:space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
            {areasError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{areasError}</p>}
            {renderLocationCard("pickup")}
            {renderLocationCard("dropoff")}

            <section aria-live="polite" className="rounded-xl border border-teal-200 bg-white p-3 text-center shadow-sm">
              <h2 className="text-sm font-extrabold text-teal-900">سعر المشوار بين المنطقتين</h2>
              {formData.pickupAreaId !== null && formData.dropoffAreaId !== null && (
                <p className="mt-0.5 text-xs font-semibold text-slate-600">
                  الاستلام: {areas.find((a) => a.id === formData.pickupAreaId)?.nameAr} | التسليم: {areas.find((a) => a.id === formData.dropoffAreaId)?.nameAr}
                </p>
              )}
              {formData.pickupAreaId === null || formData.dropoffAreaId === null ? (
                <p className="mt-1 text-xs text-slate-600">اختر منطقة الاستلام ومنطقة التسليم لعرض السعر.</p>
              ) : currentFareQuote?.status === "available" ? (
                <p className="mt-1 text-lg font-extrabold text-emerald-800">{currentFareQuote.priceEgp} جنيه</p>
              ) : currentFareQuote?.status === "unavailable" ? (
                <p role="status" className="mt-1 text-xs font-bold text-amber-800">{currentFareQuote.message}</p>
              ) : <p role="status" className="mt-1 text-xs text-slate-600">جاري التسعير...</p>}
            </section>

            <section className="rounded-xl border border-teal-100 bg-white p-3 shadow-sm">
              <label htmlFor="order-details" className="mb-1 block text-sm font-extrabold text-teal-900">ملاحظات إضافية (اختياري)</label>
              <textarea id="order-details" maxLength={2000} rows={2} placeholder="اكتب أي تفاصيل تساعد المندوب..." value={formData.orderDetails} onChange={(e) => setFormData((current) => ({ ...current, orderDetails: e.target.value }))} className="w-full resize-y rounded-lg border border-slate-300 p-2 text-sm outline-none focus:border-teal-500" />
            </section>

            {formError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-800">{formError}</p>}

            <button type="submit" disabled={isSubmitting || locating !== null || !pickupSelected || !dropoffSelected || formData.pickupAreaId === null || formData.dropoffAreaId === null || currentFareQuote?.status !== "available"} className="group flex h-14 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#ffb000] to-[#ff6500] text-lg font-extrabold text-white shadow-[0_4px_0_#c94d00] transition active:translate-y-1 active:shadow-[0_1px_0_#c94d00] disabled:opacity-50 disabled:shadow-none sm:h-16 sm:text-xl">
              {isSubmitting ? <><span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> جاري إنشاء الطلب...</> : <>إنشاء الطلب <SendIcon className="h-6 w-6 group-hover:-translate-x-1 transition" /></>}
            </button>
          </form>

          <footer className="rounded-xl border-y border-teal-200 bg-white/85 px-1 py-2 shadow-sm">
            <div className="flex items-center justify-around text-[10px] font-bold text-slate-800 sm:text-xs">
              <div className="flex items-center gap-1"><svg className="h-4 w-4 text-teal-600" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 13h6l-1 9 11-13h-7l1-7Z" /></svg><span>سرعة التوصيل</span></div>
              <div className="h-4 w-px bg-teal-200"></div>
              <div className="flex items-center gap-1"><svg className="h-4 w-4 text-teal-600" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 3.5 5.5v5.8c0 5.2 3.6 9.1 8.5 10.7 4.9-1.6 8.5-5.5 8.5-10.7V5.5L12 2Zm-1.1 13.8-3.2-3.2 1.5-1.5 1.7 1.7 3.9-4 1.5 1.5-5.4 5.5Z" /></svg><span>أمان وموثوقية</span></div>
              <div className="h-4 w-px bg-teal-200"></div>
              <div className="flex items-center gap-1"><svg className="h-4 w-4 text-teal-600" viewBox="0 0 24 24" fill="none"><path d="M3 12a9 9 0 0 1 18 0v5a2 2 0 0 1-2 2h-2v-7h4M3 12v5a2 2 0 0 0 2 2h2v-7H3Zm7 7h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg><span>متابعة لحظية</span></div>
            </div>
          </footer>
        </div>
      </div>
    </main>
  );
}