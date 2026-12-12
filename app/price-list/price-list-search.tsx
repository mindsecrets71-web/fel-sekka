"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpDown, CircleDollarSign, LoaderCircle, PackageCheck } from "lucide-react";
import SearchableSelect, {
  type SearchableSelectOption,
} from "@/components/SearchableSelect";

type FareQuote =
  | { pairKey: string; status: "available"; priceEgp: string }
  | { pairKey: string; status: "unavailable"; message: string }
  | { pairKey: string; status: "error"; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isArea(value: unknown): value is { id: number; nameAr: string } {
  return (
    isRecord(value) &&
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    typeof value.nameAr === "string"
  );
}

function readErrorMessage(value: unknown, fallback: string) {
  return isRecord(value) && typeof value.error === "string"
    ? value.error
    : isRecord(value) && typeof value.message === "string"
      ? value.message
      : fallback;
}

function formatPrice(price: string) {
  const amount = Number(price);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(amount)
    : price;
}

export default function PriceListSearch() {
  const [areas, setAreas] = useState<SearchableSelectOption[]>([]);
  const [areasError, setAreasError] = useState("");
  const [isLoadingAreas, setIsLoadingAreas] = useState(true);
  const [areaLoadAttempt, setAreaLoadAttempt] = useState(0);
  const [pickupAreaId, setPickupAreaId] = useState<number | null>(null);
  const [dropoffAreaId, setDropoffAreaId] = useState<number | null>(null);
  const [pickupQuery, setPickupQuery] = useState("");
  const [dropoffQuery, setDropoffQuery] = useState("");
  const [pickupOpen, setPickupOpen] = useState(false);
  const [dropoffOpen, setDropoffOpen] = useState(false);
  const [fareQuote, setFareQuote] = useState<FareQuote | null>(null);

  const pickupArea = areas.find((area) => area.value === pickupAreaId) ?? null;
  const dropoffArea = areas.find((area) => area.value === dropoffAreaId) ?? null;
  const farePairKey =
    pickupAreaId !== null && dropoffAreaId !== null
      ? `${pickupAreaId}:${dropoffAreaId}`
      : null;
  const currentFareQuote =
    farePairKey !== null && fareQuote?.pairKey === farePairKey ? fareQuote : null;

  useEffect(() => {
    const controller = new AbortController();

    async function loadAreas() {
      try {
        const query = new URLSearchParams({ governorate: "السويس" });
        const response = await fetch(`/api/areas?${query.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(readErrorMessage(data, "تعذر تحميل المناطق."));
        }
        if (!Array.isArray(data) || !data.every(isArea)) {
          throw new Error("استجابة قائمة المناطق غير صالحة.");
        }

        if (!controller.signal.aborted) {
          setAreas(data.map((area) => ({ value: area.id, label: area.nameAr })));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setAreasError(error instanceof Error ? error.message : "تعذر تحميل المناطق.");
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingAreas(false);
      }
    }

    void loadAreas();
    return () => controller.abort();
  }, [areaLoadAttempt]);

  useEffect(() => {
    if (pickupAreaId === null || dropoffAreaId === null) {
      return;
    }

    const controller = new AbortController();
    const pairKey = `${pickupAreaId}:${dropoffAreaId}`;

    async function loadFare() {
      try {
        const query = new URLSearchParams({
          pickupAreaId: String(pickupAreaId),
          dropoffAreaId: String(dropoffAreaId),
        });
        const response = await fetch(`/api/area-fares?${query.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(readErrorMessage(data, "تعذر التحقق من سعر هذا المسار."));
        }
        if (
          isRecord(data) &&
          data.available === true &&
          typeof data.priceEgp === "string" &&
          Number.isFinite(Number(data.priceEgp))
        ) {
          if (!controller.signal.aborted) {
            setFareQuote({ pairKey, status: "available", priceEgp: data.priceEgp });
          }
          return;
        }
        if (isRecord(data) && data.available === false) {
          if (!controller.signal.aborted) {
            setFareQuote({
              pairKey,
              status: "unavailable",
              message: "السعر غير متاح لهذا المسار",
            });
          }
          return;
        }

        throw new Error("تعذر قراءة سعر هذا المسار.");
      } catch (error) {
        if (!controller.signal.aborted) {
          setFareQuote({
            pairKey,
            status: "error",
            message: error instanceof Error ? error.message : "تعذر تحميل السعر.",
          });
        }
      }
    }

    void loadFare();
    return () => controller.abort();
  }, [dropoffAreaId, pickupAreaId]);

  function swapAreas() {
    setPickupAreaId(dropoffAreaId);
    setDropoffAreaId(pickupAreaId);
    setPickupQuery(dropoffQuery);
    setDropoffQuery(pickupQuery);
    setPickupOpen(false);
    setDropoffOpen(false);
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-800 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-4xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-teal-900">قائمة أسعار المشاوير</h1>
            <p className="mt-1 text-sm text-slate-600">
              اختر منطقتي الاستلام والتسليم لمعرفة السعر المعتمد للمشوار.
            </p>
          </div>
          <Link href="/" className="text-sm font-bold text-teal-700 hover:text-teal-900">
            رجوع
          </Link>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="grid items-end gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <SearchableSelect
              id="price-pickup-area"
              label="منطقة الاستلام"
              placeholder="اختر منطقة الاستلام"
              value={pickupAreaId}
              query={pickupQuery}
              isOpen={pickupOpen}
              options={areas}
              disabled={isLoadingAreas || Boolean(areasError)}
              showLocateButton={false}
              emptyMessage="لا توجد منطقة مطابقة."
              onChange={setPickupAreaId}
              onQueryChange={(query) => setPickupQuery(query)}
              onOpenChange={setPickupOpen}
            />

            <button
              type="button"
              onClick={swapAreas}
              disabled={pickupAreaId === null && dropoffAreaId === null}
              aria-label="تبديل منطقتي الاستلام والتسليم"
              className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-teal-100 bg-teal-50 text-teal-700 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-40 md:mb-1"
            >
              <ArrowUpDown aria-hidden="true" className="h-5 w-5" />
            </button>

            <SearchableSelect
              id="price-dropoff-area"
              label="منطقة التسليم"
              placeholder="اختر منطقة التسليم"
              value={dropoffAreaId}
              query={dropoffQuery}
              isOpen={dropoffOpen}
              options={areas}
              disabled={isLoadingAreas || Boolean(areasError)}
              showLocateButton={false}
              emptyMessage="لا توجد منطقة مطابقة."
              onChange={setDropoffAreaId}
              onQueryChange={(query) => setDropoffQuery(query)}
              onOpenChange={setDropoffOpen}
            />
          </div>

          {isLoadingAreas && (
            <p role="status" className="mt-4 flex items-center gap-2 text-sm text-slate-500">
              <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
              جارٍ تحميل المناطق...
            </p>
          )}

          {areasError && (
            <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">
              <span>{areasError}</span>
              <button
                type="button"
                onClick={() => {
                  setIsLoadingAreas(true);
                  setAreasError("");
                  setAreaLoadAttempt((attempt) => attempt + 1);
                }}
                className="rounded-lg border border-red-200 px-3 py-1.5 font-bold transition hover:bg-red-100"
              >
                إعادة المحاولة
              </button>
            </div>
          )}
        </section>

        {farePairKey === null ? (
          <section className="mt-5 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
            <CircleDollarSign aria-hidden="true" className="h-6 w-6 shrink-0 text-teal-700" />
            اختر المنطقتين لعرض سعر المشوار.
          </section>
        ) : (
          <section
            aria-live="polite"
            className="mt-5 overflow-hidden rounded-2xl bg-gradient-to-br from-teal-600 to-teal-700 p-5 text-white shadow-lg shadow-teal-900/10 sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-teal-50">سعر المشوار</p>
                <p className="mt-1 text-xs text-teal-100">
                  من: {pickupArea?.label ?? pickupQuery} <span className="px-1">←</span> إلى:{" "}
                  {dropoffArea?.label ?? dropoffQuery}
                </p>
              </div>
              <span className="rounded-xl bg-white/15 p-2.5">
                <PackageCheck aria-hidden="true" className="h-5 w-5" />
              </span>
            </div>

            {currentFareQuote?.status === "available" ? (
              <p className="mt-4 flex items-baseline gap-2" dir="rtl">
                <span className="text-4xl font-black tracking-tight sm:text-5xl">
                  {formatPrice(currentFareQuote.priceEgp)}
                </span>
                <span className="text-sm font-semibold text-teal-100">جنيه</span>
              </p>
            ) : currentFareQuote?.status === "unavailable" ||
              currentFareQuote?.status === "error" ? (
              <p role="status" className="mt-4 rounded-xl bg-white/10 p-3 text-sm font-semibold">
                {currentFareQuote.message}
              </p>
            ) : (
              <div role="status" className="mt-4 flex items-center gap-3">
                <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
                <span className="text-sm font-medium text-teal-100">
                  جارٍ حساب السعر...
                </span>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
