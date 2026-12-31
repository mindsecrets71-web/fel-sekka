"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  LocateFixed,
  MapPin,
  PackagePlus,
  Phone,
  Plus,
  Sparkles,
  Store,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import SearchableSelect, {
  type SearchableSelectOption,
} from "@/components/SearchableSelect";
import MerchantOrderInbox from "./merchant-order-inbox";

type MerchantInfo = {
  id: string;
  name: string;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  pickupArea: {
    id: number;
    nameAr: string;
    governorateName: string;
  };
};
type FareQuote =
  | { status: "idle" | "loading" | "unavailable" }
  | { status: "available"; priceEgp: string };
type SubmissionResult = { orderNumber: string };
type Toast = { message: string; tone: "success" | "error" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseMerchant(value: unknown): MerchantInfo {
  if (
    !isRecord(value) ||
    !isRecord(value.merchant) ||
    typeof value.merchant.id !== "string" ||
    typeof value.merchant.name !== "string" ||
    (value.merchant.pickupLatitude !== null &&
      typeof value.merchant.pickupLatitude !== "number") ||
    (value.merchant.pickupLongitude !== null &&
      typeof value.merchant.pickupLongitude !== "number") ||
    !isRecord(value.merchant.pickupArea) ||
    typeof value.merchant.pickupArea.id !== "number" ||
    typeof value.merchant.pickupArea.nameAr !== "string" ||
    typeof value.merchant.pickupArea.governorateName !== "string"
  ) {
    throw new Error("استجابة بيانات المحل غير صالحة.");
  }
  return {
    id: value.merchant.id,
    name: value.merchant.name,
    pickupLatitude: value.merchant.pickupLatitude,
    pickupLongitude: value.merchant.pickupLongitude,
    pickupArea: {
      id: value.merchant.pickupArea.id,
      nameAr: value.merchant.pickupArea.nameAr,
      governorateName: value.merchant.pickupArea.governorateName,
    },
  };
}

function parseAreas(value: unknown): SearchableSelectOption[] {
  if (!Array.isArray(value)) throw new Error("استجابة المناطق غير صالحة.");
  const options: SearchableSelectOption[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.id !== "number" ||
      !Number.isSafeInteger(item.id) ||
      typeof item.nameAr !== "string"
    ) {
      throw new Error("بيانات المناطق غير صالحة.");
    }
    options.push({ value: item.id, label: item.nameAr });
  }
  return options;
}

async function readError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  return isRecord(body) && typeof body.error === "string" ? body.error : fallback;
}

export default function MerchantPortal({ token }: { token: string }) {
  const [merchant, setMerchant] = useState<MerchantInfo | null>(null);
  const [areas, setAreas] = useState<SearchableSelectOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [isInvalidLink, setIsInvalidLink] = useState(false);
  const [customerPhone, setCustomerPhone] = useState("");
  const [dropoffAreaId, setDropoffAreaId] = useState<number | null>(null);
  const [dropoffQuery, setDropoffQuery] = useState("");
  const [isAreaOpen, setIsAreaOpen] = useState(false);
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [fareQuote, setFareQuote] = useState<FareQuote>({ status: "idle" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingLocation, setIsSavingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submission, setSubmission] = useState<SubmissionResult | null>(null);
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [inboxRefreshSignal, setInboxRefreshSignal] = useState(0);

  function showToast(message: string, tone: Toast["tone"]) {
    setToast({ message, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }

  function goToNewOrder() {
    if (submission) {
      setSubmission(null);
      setCustomerPhone("");
      setDropoffAreaId(null);
      setDropoffQuery("");
      setDropoffAddress("");
      setSubmitError(null);
      setFareQuote({ status: "idle" });
      idempotencyRef.current = null;
    }
    window.setTimeout(
      () =>
        document
          .getElementById("merchant-order-form")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      0,
    );
  }

  useEffect(() => {
    const updateConnection = () => setIsOnline(navigator.onLine);
    updateConnection();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const merchantResponse = await fetch(
          `/api/merchant/${encodeURIComponent(token)}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (merchantResponse.status === 404) {
          setIsInvalidLink(true);
          return;
        }
        if (!merchantResponse.ok) {
          throw new Error(await readError(merchantResponse, "تعذر تحميل بيانات المحل."));
        }
        const loadedMerchant = parseMerchant(await merchantResponse.json());
        const areaResponse = await fetch(
          `/api/areas?governorate=${encodeURIComponent(loadedMerchant.pickupArea.governorateName)}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!areaResponse.ok) {
          throw new Error(await readError(areaResponse, "تعذر تحميل مناطق التسليم."));
        }
        const loadedAreas = parseAreas(await areaResponse.json());
        if (controller.signal.aborted) return;
        setMerchant(loadedMerchant);
        setAreas(loadedAreas);
      } catch (error) {
        if (controller.signal.aborted) return;
        setPageError(error instanceof Error ? error.message : "تعذر تحميل بيانات المحل.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    })();

    return () => controller.abort();
  }, [token]);

  useEffect(() => {
    if (!merchant || dropoffAreaId === null) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const query = new URLSearchParams({
          pickupAreaId: String(merchant.pickupArea.id),
          dropoffAreaId: String(dropoffAreaId),
        });
        const response = await fetch(`/api/area-fares?${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: unknown = await response.json();
        if (
          !response.ok ||
          !isRecord(data) ||
          data.available !== true ||
          typeof data.priceEgp !== "string"
        ) {
          if (!controller.signal.aborted) {
            setFareQuote({ status: "unavailable" });
          }
          return;
        }
        if (!controller.signal.aborted) {
          setFareQuote({ status: "available", priceEgp: data.priceEgp });
        }
      } catch {
        if (!controller.signal.aborted) setFareQuote({ status: "unavailable" });
      }
    })();

    return () => controller.abort();
  }, [dropoffAreaId, merchant]);

  function changeDropoffArea(value: number | null) {
    setDropoffAreaId(value);
    setFareQuote({ status: value === null ? "idle" : "loading" });
    setSubmitError(null);
  }

  async function saveMerchantLocation(latitude: number, longitude: number) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch("/api/merchant/location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          token,
          lat: latitude,
          lng: longitude,
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        console.error("Merchant pickup location API returned an error.", {
          status: response.status,
        });
        throw new Error(
          isRecord(body) && typeof body.error === "string"
            ? body.error
            : "تعذر حفظ موقع المحل.",
        );
      }
      if (
        !isRecord(body) ||
        body.success !== true ||
        typeof body.pickupLatitude !== "number" ||
        typeof body.pickupLongitude !== "number"
      ) {
        throw new Error("استجابة حفظ الموقع غير صالحة.");
      }
      const savedLatitude = body.pickupLatitude;
      const savedLongitude = body.pickupLongitude;
      console.info("Merchant pickup location saved.");
      setMerchant((current) =>
        current
          ? {
              ...current,
              pickupLatitude: savedLatitude,
              pickupLongitude: savedLongitude,
            }
          : current,
      );
      setLocationMessage("تم تحديد موقع المحل بنجاح.");
      showToast("تم تحديث موقع المحل بنجاح.", "success");
    } catch (error) {
      console.error("Merchant pickup location save failed.", {
        errorType: error instanceof Error ? error.name : "unknown",
      });
      const message =
        error instanceof DOMException && error.name === "AbortError"
          ? "انتهت مهلة الاتصال بالخادم. أعد المحاولة."
          : error instanceof Error && error.name !== "TypeError"
            ? error.message
            : "تعذر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.";
      setLocationError(`فشل حفظ الموقع: ${message}`);
      showToast(`فشل حفظ الموقع: ${message}`, "error");
    } finally {
      window.clearTimeout(timeoutId);
      setIsSavingLocation(false);
    }
  }

  function locateMerchant() {
    setLocationError(null);
    setLocationMessage(null);
    if (!navigator.geolocation) {
      setLocationError("الموقع غير متاح على هذا المتصفح أو الجهاز.");
      return;
    }

    setIsSavingLocation(true);
    console.info("Merchant geolocation request started.");
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          console.info("Merchant geolocation received a position.");
          void saveMerchantLocation(
            position.coords.latitude,
            position.coords.longitude,
          );
        },
        (error) => {
          const messages: Record<number, string> = {
            1: "الإذن مرفوض. اسمح للمتصفح بالوصول إلى موقعك ثم أعد المحاولة.",
            2: "الموقع غير متاح. تحقق من إعدادات الموقع ثم أعد المحاولة.",
            3: "انتهت مهلة تحديد الموقع. أعد المحاولة.",
          };
          console.warn("Merchant geolocation request failed.", {
            code: error.code,
          });
          setLocationError(messages[error.code] ?? "تعذر تحديد الموقع. أعد المحاولة.");
          setIsSavingLocation(false);
        },
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 },
      );
    } catch (error) {
      console.warn("Merchant geolocation request could not start.", {
        errorType: error instanceof Error ? error.name : "unknown",
      });
      setLocationError("الموقع غير متاح حاليًا. تحقق من إعدادات المتصفح وأعد المحاولة.");
      setIsSavingLocation(false);
    }
  }

  async function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!merchant || dropoffAreaId === null || fareQuote.status !== "available") return;
    if (
      merchant.pickupLatitude === null ||
      merchant.pickupLongitude === null
    ) {
      setSubmitError("يجب تحديد موقع المحل أولاً.");
      return;
    }
    if (!/^01[0125]\d{8}$/.test(customerPhone.trim())) {
      setSubmitError("أدخل رقم هاتف مصريًا صحيحًا مكوّنًا من 11 رقمًا.");
      return;
    }
    const basePayload = {
      token,
      customerPhone: customerPhone.trim(),
      dropoffAreaId,
      dropoffAddress: dropoffAddress.trim(),
      expectedFarePriceEgp: fareQuote.priceEgp,
    };
    const signature = JSON.stringify(basePayload);
    if (!idempotencyRef.current || idempotencyRef.current.signature !== signature) {
      idempotencyRef.current = { signature, key: crypto.randomUUID() };
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const response = await fetch("/api/merchant/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...basePayload,
          idempotencyKey: idempotencyRef.current.key,
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = isRecord(body) && typeof body.error === "string"
          ? body.error
          : "تعذر إرسال الطلب.";
        if (
          response.status === 409 &&
          isRecord(body) &&
          body.code === "FARE_CHANGED" &&
          typeof body.priceEgp === "string"
        ) {
          setFareQuote({ status: "available", priceEgp: body.priceEgp });
        }
        const safeMessage =
          isRecord(body) && body.code === "FARE_CHANGED"
            ? "تغيرت تفاصيل التوصيل. راجع بيانات المنطقة وحاول مرة أخرى."
            : isRecord(body) && body.code === "FARE_UNAVAILABLE"
              ? "التوصيل غير متاح لهذه المنطقة حاليًا."
              : message;
        setSubmitError(safeMessage);
        showToast(safeMessage, "error");
        return;
      }
      if (!isRecord(body) || typeof body.orderNumber !== "string") {
        throw new Error("استجابة إرسال الطلب غير صالحة.");
      }
      setSubmission({ orderNumber: body.orderNumber });
      setInboxRefreshSignal((current) => current + 1);
      showToast("تم إرسال الطلب بنجاح.", "success");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "تعذر إرسال الطلب.";
      setSubmitError(message);
      showToast(message, "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <main dir="rtl" className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-5 text-sm font-bold text-teal-900 shadow-sm">
          <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
          جارٍ التحقق من رابط المحل...
        </div>
      </main>
    );
  }

  if (isInvalidLink) {
    return (
      <main dir="rtl" className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <section className="w-full max-w-md rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm">
          <AlertCircle aria-hidden="true" className="mx-auto h-12 w-12 text-red-500" />
          <h1 className="mt-4 text-2xl font-black text-gray-950">رابط غير صالح</h1>
          <p className="mt-2 text-sm leading-6 text-gray-600">
            تحقق من الرابط الذي أرسله لك فريق في السكة.
          </p>
        </section>
      </main>
    );
  }

  if (pageError || !merchant) {
    return (
      <main dir="rtl" className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <section role="alert" className="w-full max-w-md rounded-3xl border border-amber-100 bg-white p-8 text-center shadow-sm">
          <AlertCircle aria-hidden="true" className="mx-auto h-12 w-12 text-amber-500" />
          <h1 className="mt-4 text-xl font-black text-gray-950">تعذر فتح بوابة المحل</h1>
          <p className="mt-2 text-sm leading-6 text-gray-600">
            {pageError ?? "تعذر تحميل بيانات المحل."}
          </p>
        </section>
      </main>
    );
  }

  const hasLocation =
    merchant.pickupLatitude !== null && merchant.pickupLongitude !== null;

  return (
    <main dir="rtl" className="min-h-screen bg-gradient-to-b from-teal-50/60 via-gray-50 to-white px-4 pb-32 pt-5 text-gray-900 sm:px-6 sm:pt-8">
      <div className="mx-auto max-w-7xl">
        <motion.header
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="overflow-hidden rounded-[2rem] bg-gradient-to-l from-teal-950 via-teal-900 to-teal-700 p-5 text-white shadow-xl shadow-teal-950/10 sm:p-8 lg:p-10"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
                <Store aria-hidden="true" className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-teal-100">بوابة المحل</p>
                <p className="truncate text-lg font-black sm:text-xl">{merchant.name}</p>
              </div>
              <span
                aria-label={
                  isOnline
                    ? "اتصال الإنترنت متاح"
                    : "لا يوجد اتصال بالإنترنت"
                }
                className={`mr-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                  isOnline
                    ? "bg-emerald-300/15 text-emerald-100 ring-1 ring-emerald-200/20"
                    : "bg-red-300/15 text-red-100 ring-1 ring-red-200/20"
                }`}
              >
                {isOnline ? (
                  <Wifi aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <WifiOff aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                {isOnline ? "متصل" : "غير متصل"}
              </span>
            </div>
            <button
              type="button"
              onClick={goToNewOrder}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-black text-teal-900 shadow-sm transition hover:-translate-y-0.5 hover:bg-teal-50"
            >
              <PackagePlus aria-hidden="true" className="h-5 w-5" />
              طلب جديد
            </button>
          </div>

          <div className="mt-8 max-w-3xl">
            <p className="text-sm font-bold text-teal-100">أهلاً بك في لوحة تحكم</p>
            <h1 className="mt-1 text-2xl font-black leading-tight sm:text-4xl">
              {merchant.name} <span aria-hidden="true">👋</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-teal-50/90 sm:text-base">
              أنشئ طلبات التوصيل، وتابع حالتها، وتواصل مع العميل من مكان واحد.
            </p>
          </div>
        </motion.header>

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
          className="my-5 flex flex-col gap-4 rounded-3xl border border-teal-100 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-800">
              <Sparkles aria-hidden="true" className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-lg font-black text-gray-950 sm:text-xl">
                محتاج تبعت طلب توصيل؟
              </h2>
              <p className="mt-1 text-sm leading-6 text-gray-600">
                اكتب بيانات العميل وعنوانه، وفريق التوصيل هيتابع معاك.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={goToNewOrder}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-800 px-5 text-sm font-extrabold text-white shadow-lg shadow-teal-900/10 transition hover:-translate-y-0.5 hover:bg-teal-900"
          >
            <Plus aria-hidden="true" className="h-5 w-5" />
            ابدأ طلب جديد
          </button>
        </motion.section>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(360px,0.9fr)] lg:gap-6">
          <MerchantOrderInbox
            token={token}
            pickupLatitude={merchant.pickupLatitude}
            pickupLongitude={merchant.pickupLongitude}
            onToast={showToast}
            refreshSignal={inboxRefreshSignal}
          />

          <section aria-labelledby="merchant-new-order-title" className="space-y-4">
            <div className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                  <PackagePlus aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="merchant-new-order-title" className="text-xl font-black text-gray-950">
                    إرسال طلب جديد
                  </h2>
                  <p className="mt-1 text-xs text-gray-500">
                    املأ بيانات العميل ومكان التسليم
                  </p>
                </div>
              </div>
            </div>

        <AnimatePresence mode="wait" initial={false}>
          {submission ? (
            <motion.section
              key="success"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-2xl border border-emerald-100 bg-white p-6 text-center shadow-sm sm:p-8"
            >
              <CheckCircle2 aria-hidden="true" className="mx-auto h-14 w-14 text-emerald-600" />
              <h2 className="mt-4 text-2xl font-black text-gray-950">تم إرسال الطلب بنجاح</h2>
              <p className="mt-2 text-sm text-gray-600">رقم الطلب</p>
              <p className="mt-1 text-xl font-extrabold text-teal-800" dir="ltr">
                {submission.orderNumber}
              </p>
              <p className="mt-4 text-base font-extrabold text-gray-900">
                أقرب مندوب شحن هيتواصل معاك لاستلام الطلب.
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
                <Link
                  href={`/merchant/${encodeURIComponent(token)}/track/${encodeURIComponent(submission.orderNumber)}`}
                  className="inline-flex min-h-12 items-center justify-center rounded-xl bg-orange-500 px-6 text-sm font-extrabold text-white transition hover:bg-orange-600"
                >
                  متابعة الطلب
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSubmission(null);
                    setCustomerPhone("");
                    setDropoffAreaId(null);
                    setDropoffQuery("");
                    setDropoffAddress("");
                    setSubmitError(null);
                    idempotencyRef.current = null;
                  }}
                  className="min-h-12 rounded-xl bg-teal-700 px-6 text-sm font-extrabold text-white transition hover:bg-teal-800"
                >
                  طلب جديد
                </button>
              </div>
            </motion.section>
          ) : (
            <motion.div
              key="form"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <form id="merchant-order-form" onSubmit={submitOrder} className="space-y-4">
                <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                      <Store aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-gray-500">اسم المحل</p>
                      <h2 className="font-extrabold text-gray-950">{merchant.name}</h2>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl bg-teal-50/70 p-4">
                    <MapPin aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                    <div>
                      <p className="text-xs font-bold text-teal-800">منطقة الاستلام</p>
                      <p className="mt-1 font-extrabold text-gray-900">
                        {merchant.pickupArea.nameAr}
                        <span className="mr-1 text-sm font-medium text-gray-500">
                          · {merchant.pickupArea.governorateName}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-gray-500">محددة مسبقًا من إدارة الخدمة</p>
                    </div>
                  </div>
                  {hasLocation ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-sm font-bold text-emerald-800">
                        موقع المحل محدد ✓
                      </p>
                      <button
                        type="button"
                        onClick={locateMerchant}
                        disabled={isSavingLocation}
                        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-emerald-300 bg-white px-3 text-sm font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isSavingLocation ? (
                          <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
                        ) : (
                          <LocateFixed aria-hidden="true" className="h-4 w-4" />
                        )}
                        {isSavingLocation
                          ? "جارٍ تحديث الموقع..."
                          : locationError
                            ? "إعادة المحاولة"
                            : "تحديث الموقع"}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <p className="text-sm font-bold text-amber-900">
                        يرجى تحديد موقع المحل أولاً لإكمال الطلب.
                      </p>
                      <button
                        type="button"
                        onClick={locateMerchant}
                        disabled={isSavingLocation}
                        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-extrabold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isSavingLocation ? (
                          <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
                        ) : (
                          <LocateFixed aria-hidden="true" className="h-5 w-5" />
                        )}
                        {isSavingLocation
                          ? "جارٍ تحديد الموقع وحفظه..."
                          : locationError
                            ? "إعادة المحاولة"
                            : "تحديد موقع المحل"}
                      </button>
                    </div>
                  )}
                  {locationMessage && (
                    <p role="status" className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700">
                      <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
                      {locationMessage}
                    </p>
                  )}
                  {locationError && (
                    <p role="alert" className="mt-3 text-sm font-semibold text-red-700">
                      {locationError}
                    </p>
                  )}
                </section>

                <section className="space-y-5 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
                  <div>
                    <label htmlFor="merchant-customer-phone" className="mb-2 block text-sm font-bold text-gray-800">
                      رقم هاتف العميل
                    </label>
                    <div className="flex min-h-12 items-center gap-3 rounded-xl border border-gray-200 px-3 focus-within:border-teal-500 focus-within:ring-4 focus-within:ring-teal-50">
                      <Phone aria-hidden="true" className="h-5 w-5 text-gray-400" />
                      <input
                        id="merchant-customer-phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        dir="ltr"
                        value={customerPhone}
                        onChange={(event) => setCustomerPhone(event.target.value.replace(/\D/g, "").slice(0, 11))}
                        placeholder="01xxxxxxxxx"
                        required
                        className="min-w-0 flex-1 bg-transparent py-2 text-right text-sm font-semibold outline-none placeholder:font-normal placeholder:text-gray-400"
                      />
                    </div>
                  </div>

                  <SearchableSelect
                    id="merchant-dropoff-area"
                    label="منطقة التسليم"
                    placeholder="ابحث واختر منطقة التسليم"
                    value={dropoffAreaId}
                    query={dropoffQuery}
                    isOpen={isAreaOpen}
                    options={areas}
                    disabled={areas.length === 0}
                    showLocateButton={false}
                    emptyMessage="لا توجد منطقة مطابقة."
                    onChange={changeDropoffArea}
                    onQueryChange={(query, source) => {
                      setDropoffQuery(query);
                      if (source === "selection") setSubmitError(null);
                    }}
                    onOpenChange={setIsAreaOpen}
                  />
                  {dropoffAreaId !== null && fareQuote.status === "loading" && (
                    <p role="status" className="text-xs font-semibold text-gray-500">
                      جارٍ التحقق من إمكانية التوصيل للمنطقة...
                    </p>
                  )}
                  {dropoffAreaId !== null && fareQuote.status === "unavailable" && (
                    <p role="alert" className="text-xs font-semibold text-amber-800">
                      تعذر التحقق من إمكانية التوصيل حاليًا. أعد اختيار المنطقة للمحاولة.
                    </p>
                  )}

                  <label htmlFor="merchant-dropoff-address" className="block text-sm font-bold text-gray-800">
                    تفاصيل إضافية لعنوان العميل{" "}
                    <span className="font-normal text-gray-400">(اختياري)</span>
                    <input
                      id="merchant-dropoff-address"
                      type="text"
                      maxLength={300}
                      value={dropoffAddress}
                      onChange={(event) => setDropoffAddress(event.target.value)}
                      placeholder="الشارع، رقم المبنى أو علامة مميزة"
                      className="mt-2 min-h-12 w-full rounded-xl border border-gray-200 px-3 text-sm font-medium outline-none transition placeholder:font-normal placeholder:text-gray-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
                    />
                  </label>
                </section>

                {submitError && (
                  <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm font-semibold text-red-800">
                    {submitError}
                  </p>
                )}
              </form>

              <div className="sticky bottom-0 z-20 mt-4 border-t border-gray-200 bg-gray-50/95 py-3 backdrop-blur">
                <button
                  type="submit"
                  form="merchant-order-form"
                  disabled={
                    isSubmitting ||
                    isSavingLocation ||
                    !hasLocation ||
                    !/^01[0125]\d{8}$/.test(customerPhone.trim()) ||
                    dropoffAreaId === null ||
                    fareQuote.status !== "available"
                  }
                  className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 px-5 text-base font-extrabold text-white shadow-lg shadow-orange-500/20 transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
                  ) : (
                    <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
                  )}
                  {isSubmitting ? "جارٍ إرسال الطلب..." : "تم - إرسال الطلب"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
          </section>
        </div>
      </div>
      <AnimatePresence>
        {toast && (
          <motion.div
            key={`${toast.tone}-${toast.message}`}
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            role={toast.tone === "error" ? "alert" : "status"}
            className={`fixed left-4 right-4 top-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold shadow-xl sm:left-auto sm:right-6 ${
              toast.tone === "success"
                ? "bg-emerald-800 text-white"
                : "bg-red-800 text-white"
            }`}
          >
            {toast.tone === "success" ? (
              <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
            ) : (
              <AlertCircle aria-hidden="true" className="h-5 w-5 shrink-0" />
            )}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
