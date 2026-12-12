"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  LocateFixed,
  LoaderCircle,
  Store,
} from "lucide-react";

type AreaOption = { id: number; nameAr: string; governorateName: string };
type MerchantItem = {
  id: string;
  name: string;
  phone: string | null;
  token: string;
  isActive: boolean;
  createdAt: string;
  pickupArea: {
    id: number;
    nameAr: string;
    governorate: { nameAr: string };
  };
};
type MerchantPayload = { merchants: MerchantItem[]; areas: AreaOption[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMerchantItem(value: unknown): value is MerchantItem {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (value.phone === null || typeof value.phone === "string") &&
    typeof value.token === "string" &&
    typeof value.isActive === "boolean" &&
    typeof value.createdAt === "string" &&
    isRecord(value.pickupArea) &&
    typeof value.pickupArea.id === "number" &&
    typeof value.pickupArea.nameAr === "string" &&
    isRecord(value.pickupArea.governorate) &&
    typeof value.pickupArea.governorate.nameAr === "string"
  );
}

function isAreaOption(value: unknown): value is AreaOption {
  return (
    isRecord(value) &&
    typeof value.id === "number" &&
    typeof value.nameAr === "string" &&
    typeof value.governorateName === "string"
  );
}

function parseMerchantPayload(value: unknown): MerchantPayload {
  if (!isRecord(value) || !Array.isArray(value.merchants) || !Array.isArray(value.areas)) {
    throw new Error("استجابة المحلات غير صالحة.");
  }
  const merchants = value.merchants.filter(isMerchantItem);
  const areas = value.areas.filter(isAreaOption);
  if (merchants.length !== value.merchants.length || areas.length !== value.areas.length) {
    throw new Error("بيانات المحلات أو المناطق غير صالحة.");
  }
  return { merchants, areas };
}

async function readError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  return isRecord(body) && typeof body.error === "string" ? body.error : fallback;
}

function merchantLink(token: string) {
  return `https://fel-sekka.vercel.app/merchant/${encodeURIComponent(token)}`;
}

export default function MerchantManager() {
  const [data, setData] = useState<MerchantPayload>({ merchants: [], areas: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [name, setName] = useState("");
  const [pickupAreaId, setPickupAreaId] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedMerchantId, setCopiedMerchantId] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void (async () => {
      try {
        const response = await fetch("/api/admin/merchants", { cache: "no-store" });
        if (!response.ok) throw new Error(await readError(response, "تعذر تحميل بيانات المحلات."));
        const payload = parseMerchantPayload(await response.json());
        if (isCurrent) setData(payload);
      } catch (error) {
        if (isCurrent) {
          setPageError(error instanceof Error ? error.message : "تعذر تحميل بيانات المحلات.");
        }
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    })();
    return () => {
      isCurrent = false;
    };
  }, []);

  function locateMerchant() {
    setLocationMessage(null);
    setLocationError(null);
    setLatitude(null);
    setLongitude(null);

    if (!navigator.geolocation) {
      setLocationError("المتصفح لا يدعم تحديد الموقع.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);
        setLocationMessage("تم تحديد الموقع بنجاح.");
        setIsLocating(false);
      },
      (error) => {
        const messages: Record<number, string> = {
          1: "لم يتم السماح بالوصول إلى الموقع. تحقق من صلاحيات المتصفح.",
          2: "تعذر تحديد الموقع الحالي. حاول مرة أخرى.",
          3: "انتهت مهلة تحديد الموقع. حاول مرة أخرى.",
        };
        setLocationError(messages[error.code] ?? "تعذر تحديد الموقع الحالي.");
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  async function createMerchant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    const selectedAreaId = Number(pickupAreaId);
    if (!name.trim() || !Number.isSafeInteger(selectedAreaId) || selectedAreaId < 1) {
      setFormError("أدخل اسم المحل واختر منطقة الاستلام.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/admin/merchants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          pickupAreaId: selectedAreaId,
          latitude,
          longitude,
        }),
      });
      if (!response.ok) {
        setFormError(await readError(response, "تعذر إضافة المحل."));
        return;
      }
      const body: unknown = await response.json();
      if (!isRecord(body) || !isRecord(body.merchant)) {
        throw new Error("استجابة إضافة المحل غير صالحة.");
      }
      const created = body.merchant;
      const merged = parseMerchantPayload({
        merchants: [created],
        areas: data.areas,
      });
      setData((current) => ({
        ...current,
        merchants: [merged.merchants[0], ...current.merchants],
      }));
      setName("");
      setPickupAreaId("");
      setLatitude(null);
      setLongitude(null);
      setLocationMessage(null);
      setLocationError(null);
      setNotice("تمت إضافة المحل. انسخ الرابط وشاركه معه.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "تعذر إضافة المحل.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function copyLink(merchant: MerchantItem) {
    setPageError(null);
    try {
      await navigator.clipboard.writeText(merchantLink(merchant.token));
      setCopiedMerchantId(merchant.id);
    } catch (error) {
      console.error("Could not copy merchant portal link:", error);
      setPageError("تعذر نسخ الرابط. انسخه يدويًا من الحقل الظاهر.");
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/admin"
          className="mb-5 inline-flex min-h-10 items-center gap-2 text-sm font-bold text-teal-800 hover:text-teal-950"
        >
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
          لوحة الإدارة
        </Link>

        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg sm:p-8">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
            <Store aria-hidden="true" className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-3xl font-black">إدارة المحلات</h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-teal-50">
            أضف المحل وحدد منطقة استلامه، ثم انسخ رابط الطلب الخاص به وشاركه معه.
          </p>
        </header>

        {pageError && (
          <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
            {pageError}
          </p>
        )}

        <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-xl font-extrabold">إضافة محل جديد</h2>
          <form onSubmit={createMerchant} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-bold text-slate-700">
              اسم المحل
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                required
                placeholder="مثال: محل النور"
                className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 font-medium outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
              />
            </label>
            <label className="text-sm font-bold text-slate-700">
              منطقة الاستلام
              <select
                value={pickupAreaId}
                onChange={(event) => setPickupAreaId(event.target.value)}
                required
                disabled={data.areas.length === 0}
                className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 font-medium outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-50 disabled:bg-slate-100"
              >
                <option value="">اختر منطقة الاستلام</option>
                {data.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.nameAr} - {area.governorateName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={locateMerchant}
                disabled={isLocating || isSubmitting}
                className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 text-xs font-bold text-teal-800 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLocating ? (
                  <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                ) : (
                  <LocateFixed aria-hidden="true" className="h-4 w-4" />
                )}
                {isLocating ? "جارٍ تحديد الموقع..." : "تحديد موقع المحل"}
              </button>
              {locationMessage && (
                <span role="status" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                  {locationMessage}
                </span>
              )}
              {locationError && (
                <span role="alert" className="mt-2 block text-xs font-semibold text-red-700">
                  {locationError}
                </span>
              )}
            </label>
            {formError && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800 sm:col-span-2">
                {formError}
              </p>
            )}
            {notice && (
              <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 sm:col-span-2">
                {notice}
              </p>
            )}
            <button
              type="submit"
              disabled={isSubmitting || isLocating || isLoading || data.areas.length === 0}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 font-extrabold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2 sm:justify-self-start"
            >
              {isSubmitting && <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />}
              {isSubmitting ? "جارٍ الإضافة..." : "إضافة المحل وإنشاء الرابط"}
            </button>
            {!isLoading && data.areas.length === 0 && (
              <p className="text-sm text-amber-800 sm:col-span-2">
                لا توجد مناطق نشطة يمكن اختيارها كمنطقة استلام.
              </p>
            )}
          </form>
        </section>

        <section className="mt-7">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold">المحلات المسجلة</h2>
              <p className="mt-1 text-sm text-slate-500">روابط الطلب خاصة بكل محل؛ شاركها مع أصحابها فقط.</p>
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-bold text-teal-800">
              {data.merchants.length}
            </span>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-white p-10 text-slate-600 shadow-sm">
              <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
              جارٍ تحميل المحلات...
            </div>
          ) : data.merchants.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              لم تتم إضافة محلات بعد.
            </p>
          ) : (
            <div className="space-y-3">
              {data.merchants.map((merchant) => (
                <article key={merchant.id} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-extrabold">{merchant.name}</h3>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${merchant.isActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                          {merchant.isActive ? "نشط" : "غير نشط"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        منطقة الاستلام: {merchant.pickupArea.nameAr} - {merchant.pickupArea.governorate.nameAr}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyLink(merchant)}
                      disabled={!merchant.isActive}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-teal-200 px-3 text-sm font-bold text-teal-800 transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Copy aria-hidden="true" className="h-4 w-4" />
                      {copiedMerchantId === merchant.id ? "تم النسخ" : "نسخ الرابط"}
                    </button>
                  </div>
                  <input
                    readOnly
                    aria-label={`رابط طلب ${merchant.name}`}
                    value={merchantLink(merchant.token)}
                    onFocus={(event) => event.currentTarget.select()}
                    className="mt-4 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-600 outline-none"
                    dir="ltr"
                  />
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
