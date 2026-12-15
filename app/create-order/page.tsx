"use client";

import { motion } from "framer-motion";
import {
  ArrowUpDown,
  CheckCircle2,
  LoaderCircle,
  MapPin,
  PackageCheck,
  Send,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import SearchableSelect, {
  type SearchableSelectOption,
} from "@/components/SearchableSelect";
import { isFinalCustomerOrderStatus } from "@/lib/order-workflow";

type Area = {
  id: number;
  nameAr: string;
};
type LocationKind = "pickup" | "dropoff";
type AreaSearch = Record<LocationKind, string>;
type LocationMessage = {
  kind: "error";
  text: string;
} | null;
type GpsSuggestion = {
  kind: LocationKind;
  query: string;
};
type FareQuote =
  | { pairKey: string; status: "loading" }
  | { pairKey: string; status: "available"; priceEgp: string }
  | { pairKey: string; status: "unavailable"; message: string };
const SUEZ_GOVERNORATE_NAME = "السويس";
const idempotencyStorageKey = "fel-sekka:create-order";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isCustomerOrderListEntry(
  value: unknown,
): value is { status: { code: string; isFinal?: boolean } } {
  return (
    isRecord(value) &&
    isRecord(value.status) &&
    typeof value.status.code === "string" &&
    (value.status.isFinal === undefined || typeof value.status.isFinal === "boolean")
  );
}

function getIdempotencyKey(fingerprint: string) {
  const storedValue = localStorage.getItem(idempotencyStorageKey);
  if (storedValue) {
    try {
      const parsed: unknown = JSON.parse(storedValue);
      if (
        isRecord(parsed) &&
        typeof parsed.fingerprint === "string" &&
        typeof parsed.key === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          parsed.key,
        ) &&
        parsed.fingerprint === fingerprint
      ) {
        return parsed.key;
      }
    } catch {
      localStorage.removeItem(idempotencyStorageKey);
    }
  }

  const key = crypto.randomUUID();
  localStorage.setItem(idempotencyStorageKey, JSON.stringify({ fingerprint, key }));
  return key;
}

export default function CreateOrderPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoadingAreas, setIsLoadingAreas] = useState(true);
  const [areasError, setAreasError] = useState("");
  const [isCheckingActiveOrder, setIsCheckingActiveOrder] = useState(true);
  const [hasActiveOrder, setHasActiveOrder] = useState(false);
  const [activeOrderError, setActiveOrderError] = useState("");
  const [activeOrderCheckAttempt, setActiveOrderCheckAttempt] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [locating, setLocating] = useState<LocationKind | null>(null);
  const [pickupPin, setPickupPin] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [isLocatingPickupPin, setIsLocatingPickupPin] = useState(false);
  const [pickupPinMessage, setPickupPinMessage] = useState("");
  const [gpsSuggestion, setGpsSuggestion] = useState<GpsSuggestion | null>(null);
  const [openAreaPicker, setOpenAreaPicker] = useState<LocationKind | null>(null);
  const [locationMessages, setLocationMessages] = useState<
    Record<LocationKind, LocationMessage>
  >({ pickup: null, dropoff: null });
  const [areaSearches, setAreaSearches] = useState<AreaSearch>({
    pickup: "",
    dropoff: "",
  });
  const [fareQuote, setFareQuote] = useState<FareQuote | null>(null);
  const [formError, setFormError] = useState("");
  const locationRequestId = useRef<Record<LocationKind, number>>({
    pickup: 0,
    dropoff: 0,
  });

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

  const options = useMemo<SearchableSelectOption[]>(
    () => areas.map((area) => ({ value: area.id, label: area.nameAr })),
    [areas],
  );
  const gpsUsedFor = gpsSuggestion?.kind ?? null;
  const pickupArea = areas.find((area) => area.id === formData.pickupAreaId) ?? null;
  const dropoffArea = areas.find((area) => area.id === formData.dropoffAreaId) ?? null;
  const hasBothAreas = pickupArea !== null && dropoffArea !== null;
  const farePairKey = hasBothAreas
    ? `${pickupArea.id}:${dropoffArea.id}`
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
        const response = await fetch(`/api/areas?${query.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("تعذر تحميل المناطق. حاول تحديث الصفحة.");

        const data: unknown = await response.json();
        if (
          !Array.isArray(data) ||
          !data.every(
            (area): area is Area =>
              isRecord(area) &&
              typeof area.id === "number" &&
              typeof area.nameAr === "string",
          )
        ) {
          throw new Error("تعذر قراءة قائمة المناطق.");
        }

        setAreas(data);
        setAreasError("");
      } catch (error) {
        if (!controller.signal.aborted) {
          setAreasError(
            error instanceof Error ? error.message : "تعذر تحميل المناطق.",
          );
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
    const controller = new AbortController();
    setIsCheckingActiveOrder(true);
    setActiveOrderError("");

    async function checkForActiveOrder() {
      try {
        const response = await fetch("/api/orders", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message =
            isRecord(data) && typeof data.error === "string"
              ? data.error
              : "تعذر التحقق من طلباتك.";
          throw new Error(message);
        }
        if (
          !isRecord(data) ||
          !Array.isArray(data.orders) ||
          !data.orders.every(isCustomerOrderListEntry)
        ) {
          throw new Error("تعذر قراءة قائمة الطلبات.");
        }

        const hasActive = data.orders.some(
          (order) =>
            !isFinalCustomerOrderStatus(
              order.status.code,
              order.status.isFinal === true,
            ),
        );
        if (!controller.signal.aborted) {
          setHasActiveOrder(hasActive);
          setActiveOrderError("");
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setActiveOrderError(
            error instanceof Error ? error.message : "تعذر التحقق من طلباتك.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setIsCheckingActiveOrder(false);
      }
    }

    void checkForActiveOrder();
    return () => controller.abort();
  }, [activeOrderCheckAttempt, session?.user?.role, status]);

  useEffect(() => {
    if (farePairKey === null) {
      setFareQuote(null);
      return;
    }

    const controller = new AbortController();
    const pairKey = farePairKey;
    setFareQuote({ pairKey, status: "loading" });

    const timer = window.setTimeout(() => {
      async function loadFareQuote() {
        try {
          const query = new URLSearchParams({
            pickupAreaId: String(formData.pickupAreaId),
            dropoffAreaId: String(formData.dropoffAreaId),
          });
          const response = await fetch(`/api/area-fares?${query.toString()}`, {
            cache: "no-store",
            signal: controller.signal,
          });
          const result: unknown = await response.json().catch(() => null);

          if (!response.ok) {
            const serverError =
              isRecord(result) && typeof result.error === "string"
                ? result.error
                : null;
            if (!controller.signal.aborted) {
              setFareQuote({
                pairKey,
                status: "unavailable",
                message:
                  serverError ??
                  (response.status >= 500
                    ? "تعذر التحقق من تفاصيل الرحلة حاليًا. حاول مرة أخرى."
                    : "تعذر تجهيز بيانات الرحلة. حاول مرة أخرى."),
              });
            }
            return;
          }

          if (
            isRecord(result) &&
            result.available === true &&
            typeof result.priceEgp === "string"
          ) {
            if (!controller.signal.aborted) {
              setFareQuote({
                pairKey,
                status: "available",
                priceEgp: result.priceEgp,
              });
            }
            return;
          }

          const message =
            isRecord(result) && typeof result.message === "string"
              ? result.message
              : "تعذر إكمال الطلب بهذه المناطق حاليًا.";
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
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [farePairKey, formData.dropoffAreaId, formData.pickupAreaId]);

  const updateArea = useCallback(
    (kind: LocationKind, areaId: number | null) => {
      locationRequestId.current[kind] += 1;
      setLocating((current) => (current === kind ? null : current));
      setFormError("");

      const keepGpsCoordinates =
        areaId !== null &&
        gpsSuggestion?.kind === kind &&
        areaSearches[kind] === gpsSuggestion.query;
      const selectedAreaName = areas.find((area) => area.id === areaId)?.nameAr;
      setLocationMessages((current) => ({
        ...current,
        [kind]: keepGpsCoordinates && selectedAreaName
          ? { kind: "success", text: `تم اختيار المنطقة: ${selectedAreaName}` }
          : null,
      }));
      setFormData((current) =>
        kind === "pickup"
          ? {
              ...current,
              pickupAreaId: areaId,
              pickupLat: keepGpsCoordinates ? current.pickupLat : null,
              pickupLng: keepGpsCoordinates ? current.pickupLng : null,
            }
          : {
              ...current,
              dropoffAreaId: areaId,
              dropoffLat: keepGpsCoordinates ? current.dropoffLat : null,
              dropoffLng: keepGpsCoordinates ? current.dropoffLng : null,
            },
      );
    },
    [areaSearches, areas, gpsSuggestion],
  );

  function updateAreaSearch(
    kind: LocationKind,
    query: string,
    source: "input" | "selection",
  ) {
    if (source === "input" && gpsSuggestion?.kind === kind && query !== gpsSuggestion.query) {
      setGpsSuggestion(null);
      setLocationMessages((current) => ({ ...current, [kind]: null }));
      setFormData((current) =>
        kind === "pickup"
          ? { ...current, pickupLat: null, pickupLng: null }
          : { ...current, dropoffLat: null, dropoffLng: null },
      );
    } else if (source === "selection" && gpsSuggestion?.kind === kind) {
      setGpsSuggestion((current) =>
        current?.kind === kind ? { ...current, query } : current,
      );
    }

    setAreaSearches((current) => ({ ...current, [kind]: query }));
  }

  function clearGpsSuggestion(kind: LocationKind) {
    locationRequestId.current[kind] += 1;
    setLocating((current) => (current === kind ? null : current));
    setGpsSuggestion((current) => (current?.kind === kind ? null : current));
    setLocationMessages((current) => ({ ...current, [kind]: null }));
    setAreaSearches((current) => ({
      ...current,
      [kind]:
        areas.find(
          (area) =>
            area.id ===
            (kind === "pickup" ? formData.pickupAreaId : formData.dropoffAreaId),
        )?.nameAr ?? "",
    }));
    setFormData((current) =>
      kind === "pickup"
        ? { ...current, pickupLat: null, pickupLng: null }
        : { ...current, dropoffLat: null, dropoffLng: null },
    );
    setOpenAreaPicker(kind);
    setFormError("");
  }

  const locateArea = useCallback(
    (kind: LocationKind) => {
      if (!navigator.geolocation) {
        setLocationMessages((current) => ({
          ...current,
          [kind]: {
            kind: "error",
            text: "المتصفح لا يدعم تحديد الموقع. اختر المنطقة يدويًا.",
          },
        }));
        return;
      }

      const requestId = locationRequestId.current[kind] + 1;
      locationRequestId.current[kind] = requestId;
      setLocating(kind);
      setOpenAreaPicker(null);
      setLocationMessages((current) => ({ ...current, [kind]: null }));
      setFormError("");

      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          if (locationRequestId.current[kind] !== requestId) return;

          try {
            const query = new URLSearchParams({
              lat: String(coords.latitude),
              lng: String(coords.longitude),
            });
            const response = await fetch(`/api/geocode?${query.toString()}`, {
              cache: "no-store",
            });
            const result: unknown = await response.json().catch(() => null);

            if (locationRequestId.current[kind] !== requestId) return;
            if (!response.ok) {
              const message =
                isRecord(result) && typeof result.error === "string"
                  ? result.error
                  : "تعذر تحديد المنطقة من موقعك.";
              throw new Error(message);
            }
            if (
              !isRecord(result) ||
              !(result.areaName === null || typeof result.areaName === "string") ||
              !Array.isArray(result.candidates) ||
              !result.candidates.every((candidate) => typeof candidate === "string")
            ) {
              throw new Error("استجابة خدمة تحديد المنطقة غير صالحة.");
            }

            const areaName =
              typeof result.areaName === "string" ? result.areaName.trim() : "";
            const placeName =
              areaName ||
              result.candidates
                .map((candidate) => candidate.trim())
                .find(Boolean) ||
              "موقعك الحالي";
            const searchTerm = placeName;

            setFormData((current) =>
              kind === "pickup"
                ? {
                    ...current,
                    pickupAreaId: null,
                    pickupLat: coords.latitude,
                    pickupLng: coords.longitude,
                  }
                : {
                    ...current,
                    dropoffAreaId: null,
                    dropoffLat: coords.latitude,
                    dropoffLng: coords.longitude,
                  },
            );
            setGpsSuggestion({
              kind,
              query: searchTerm,
            });
            setAreaSearches((current) => ({
              ...current,
              [kind]: searchTerm,
            }));
            setOpenAreaPicker(kind);
          } catch (error) {
            if (locationRequestId.current[kind] === requestId) {
              setLocationMessages((current) => ({
                ...current,
                [kind]: {
                  kind: "error",
                  text:
                    error instanceof Error
                      ? error.message
                      : "تعذر تحديد المنطقة. اخترها يدويًا.",
                },
              }));
            }
          } finally {
            if (locationRequestId.current[kind] === requestId) {
              setLocating(null);
            }
          }
        },
        (error) => {
          if (locationRequestId.current[kind] !== requestId) return;
          const message =
            error.code === error.PERMISSION_DENIED
              ? "يرجى السماح للمتصفح بالوصول إلى موقعك."
              : error.code === error.TIMEOUT
                ? "انتهت مهلة تحديد الموقع، حاول مرة أخرى."
                : "تعذر تحديد موقعك. يمكنك اختيار المنطقة يدويًا.";
          setLocationMessages((current) => ({
            ...current,
            [kind]: { kind: "error", text: message },
          }));
          setLocating(null);
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
      );
    },
    [],
  );

  function swapAreas() {
    locationRequestId.current.pickup += 1;
    locationRequestId.current.dropoff += 1;
    setLocating(null);
    const pickupPinToSwap = pickupPin;
    setPickupPin(null);
    setFormData((current) => ({
      ...current,
      pickupAreaId: current.dropoffAreaId,
      pickupDetails: current.dropoffDetails,
      pickupLat: current.dropoffLat,
      pickupLng: current.dropoffLng,
      dropoffAreaId: current.pickupAreaId,
      dropoffDetails: current.pickupDetails,
      dropoffLat: pickupPinToSwap?.latitude ?? current.pickupLat,
      dropoffLng: pickupPinToSwap?.longitude ?? current.pickupLng,
    }));
    setAreaSearches((current) => ({
      pickup: current.dropoff,
      dropoff: current.pickup,
    }));
    setLocationMessages((current) => ({
      pickup: current.dropoff,
      dropoff: current.pickup,
    }));
    setGpsSuggestion((current) =>
      current === null
        ? null
        : {
            ...current,
            kind: current.kind === "pickup" ? "dropoff" : "pickup",
          },
    );
    setOpenAreaPicker(null);
    setFormError("");
  }

  function locatePickupPin() {
    if (!navigator.geolocation) {
      setPickupPinMessage("يمكنك المتابعة بدون تحديد الموقع الدقيق");
      return;
    }

    setIsLocatingPickupPin(true);
    setPickupPin(null);
    setPickupPinMessage("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPickupPin({ latitude: coords.latitude, longitude: coords.longitude });
        setPickupPinMessage("");
        setIsLocatingPickupPin(false);
      },
      (error) => {
        setPickupPinMessage(
          error.code === error.PERMISSION_DENIED
            ? "يمكنك المتابعة بدون تحديد الموقع الدقيق"
            : "تعذر تحديد موقعك. يمكنك المتابعة بالمنطقة المختارة أو المحاولة مرة أخرى.",
        );
        setIsLocatingPickupPin(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (hasActiveOrder) {
      setFormError("لديك طلب قيد التنفيذ. يرجى الانتظار حتى يكتمل أو يتم إلغاؤه.");
      return;
    }
    if (formData.pickupAreaId === null || formData.dropoffAreaId === null) {
      setFormError("اختر منطقة الاستلام ومنطقة التسليم.");
      return;
    }
    if (!currentFareQuote || currentFareQuote.status !== "available") {
      setFormError(
        currentFareQuote?.status === "unavailable"
          ? currentFareQuote.message
          : "جارٍ تجهيز بيانات الرحلة.",
      );
      return;
    }

    locationRequestId.current.pickup += 1;
    locationRequestId.current.dropoff += 1;
    setLocating(null);
    setIsSubmitting(true);
    try {
      const expectedFarePriceEgp = currentFareQuote.priceEgp;
      const pickupLat = pickupPin?.latitude ?? formData.pickupLat;
      const pickupLng = pickupPin?.longitude ?? formData.pickupLng;
      const submissionData = {
        ...formData,
        pickupLat,
        pickupLng,
        pickupLatitude: pickupLat,
        pickupLongitude: pickupLng,
        expectedFarePriceEgp,
      };
      const requestFingerprint = JSON.stringify(submissionData);
      const idempotencyKey = getIdempotencyKey(requestFingerprint);
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(submissionData),
      });
      const result: unknown = await response.json().catch(() => null);

      if (response.ok) {
        if (!isRecord(result) || typeof result.orderNumber !== "string") {
          throw new Error("تم حفظ الطلب لكن تعذر قراءة رقم الطلب.");
        }
        localStorage.removeItem(idempotencyStorageKey);
        const notificationWarning =
          typeof result.notificationWarning === "string" &&
          result.notificationWarning.length > 0;
        router.push(
          `/track-order?orderNumber=${encodeURIComponent(result.orderNumber)}&created=1${
            notificationWarning ? "&notificationWarning=1" : ""
          }`,
        );
        return;
      }

      const message =
        isRecord(result) && typeof result.error === "string"
          ? result.error
          : "حاول مرة أخرى.";
      if (
        response.status === 409 &&
        isRecord(result) &&
        result.code === "ACTIVE_ORDER_EXISTS"
      ) {
        setHasActiveOrder(true);
        return;
      }
      if (
        response.status === 409 &&
        isRecord(result) &&
        result.code === "FARE_CHANGED" &&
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
        isRecord(result) &&
        result.code === "FARE_UNAVAILABLE" &&
        farePairKey !== null
      ) {
        setFareQuote({ pairKey: farePairKey, status: "unavailable", message });
      }
      if (
        response.status === 409 &&
        isRecord(result) &&
        result.code === "PROFILE_INCOMPLETE"
      ) {
        router.replace("/complete-profile");
        return;
      }
      setFormError(`تعذر إنشاء الطلب: ${message}`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "حدث خطأ في الاتصال.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (status !== "authenticated" || session?.user?.role !== "customer") {
    return (
      <main
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-gray-50 p-6 text-gray-700"
      >
        <p className="rounded-2xl bg-white px-6 py-4 font-semibold shadow-sm">
          جارٍ تجهيز طلبك...
        </p>
      </main>
    );
  }

  if (isCheckingActiveOrder) {
    return (
      <main
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-gray-50 p-6 text-gray-700"
      >
        <p className="rounded-2xl bg-white px-6 py-4 font-semibold shadow-sm">
          جارٍ التحقق من طلباتك...
        </p>
      </main>
    );
  }

  if (activeOrderError) {
    return (
      <main
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-gray-50 p-6"
      >
        <section className="w-full max-w-md rounded-2xl border border-red-100 bg-white p-6 text-center shadow-sm">
          <p role="alert" className="text-sm font-semibold leading-6 text-red-700">
            تعذر التحقق من طلباتك، لذلك لم نعرض نموذج إنشاء الطلب.
          </p>
          <p className="mt-2 text-xs text-gray-500">{activeOrderError}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setActiveOrderCheckAttempt((attempt) => attempt + 1)}
              className="min-h-10 rounded-xl bg-teal-600 px-4 text-sm font-bold text-white transition hover:bg-teal-700"
            >
              إعادة المحاولة
            </button>
            <button
              type="button"
              onClick={() => router.push("/track-order")}
              className="min-h-10 rounded-xl bg-gray-100 px-4 text-sm font-bold text-gray-700 transition hover:bg-gray-200"
            >
              متابعة الطلبات
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (hasActiveOrder) {
    return (
      <main
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-gray-50 p-6"
      >
        <section className="w-full max-w-md rounded-2xl border border-gray-100 bg-white p-6 text-center shadow-sm sm:p-8">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <PackageCheck aria-hidden="true" className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-black text-gray-900">لديك طلب قيد التنفيذ</h1>
          <p className="mt-2 text-sm leading-6 text-gray-600">
            يرجى الانتظار حتى يكتمل أو يتم إلغاؤه قبل إنشاء طلب جديد.
          </p>
          <button
            type="button"
            onClick={() => router.push("/track-order")}
            className="mt-5 min-h-11 rounded-xl bg-orange-500 px-5 text-sm font-extrabold text-white transition hover:bg-orange-600"
          >
            الذهاب إلى متابعة الطلب
          </button>
        </section>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-gray-50 px-4 pb-36 pt-8 text-gray-900 sm:px-6 sm:pt-12"
    >
      <div className="mx-auto max-w-2xl">
        <motion.header
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-7"
        >
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800">
            <Sparkles aria-hidden="true" className="h-4 w-4" />
            مشوارك يبدأ من هنا
          </div>
          <h1 className="text-3xl font-black tracking-tight text-gray-950 sm:text-4xl">
            إنشاء طلب جديد
          </h1>
          <p className="mt-2 text-sm leading-6 text-gray-500">
            حدّد مكان الاستلام والتسليم، وسنجهز طلبك في خطوات بسيطة.
          </p>
        </motion.header>

        <form
          id="create-order-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          {areasError && (
            <p
              role="alert"
              className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm font-semibold text-red-800"
            >
              {areasError}
            </p>
          )}

          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            aria-labelledby="pickup-heading"
            className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <MapPin aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <h2 id="pickup-heading" className="font-extrabold text-gray-900">
                  مكان الاستلام
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  ابحث عن المنطقة أو استخدم موقعك الحالي
                </p>
              </div>
            </div>
            <SearchableSelect
              id="pickup-area"
              label="منطقة الاستلام"
              placeholder={isLoadingAreas ? "جارٍ تحميل المناطق..." : "ابحث عن منطقة"}
              value={formData.pickupAreaId}
              query={areaSearches.pickup}
              forceOpen={gpsSuggestion?.kind === "pickup"}
              isOpen={openAreaPicker === "pickup"}
              options={options}
              disabled={isLoadingAreas || areas.length === 0}
              isLocating={locating === "pickup"}
              locateDisabled={
                locating !== null ||
                (gpsUsedFor !== null && gpsUsedFor !== "pickup")
              }
              locateDisabledHint={
                locating !== null && locating !== "pickup"
                  ? "جارٍ تحديد الموقع في المكان الآخر."
                  : gpsUsedFor !== null && gpsUsedFor !== "pickup"
                    ? "لقد استخدمت تحديد الموقع بالفعل في الوجهة الأخرى."
                    : undefined
              }
              hasGpsSuggestion={gpsUsedFor === "pickup"}
              message={locationMessages.pickup}
              onChange={(value) => updateArea("pickup", value)}
              onQueryChange={(query, source) =>
                updateAreaSearch("pickup", query, source)
              }
              onOpenChange={(isOpen) =>
                setOpenAreaPicker(isOpen ? "pickup" : null)
              }
              onLocate={() => locateArea("pickup")}
              onClearGps={() => clearGpsSuggestion("pickup")}
            />
            <div className="mt-4 rounded-xl border border-teal-100 bg-teal-50/70 p-4">
              <h3 className="text-sm font-extrabold text-gray-800">
                تحديد موقع الاستلام بدقة <span className="font-normal text-gray-500">(اختياري)</span>
              </h3>
              <p className="mt-1 text-xs leading-5 text-gray-600">
                اختر المنطقة أعلاه، ويمكنك إضافة نقطة GPS للوصول إلى بابك مباشرة.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={locatePickupPin}
                  disabled={isLocatingPickupPin}
                  className="min-h-11 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white transition hover:bg-teal-800 disabled:cursor-wait disabled:opacity-60"
                >
                  {isLocatingPickupPin ? "جارٍ تحديد موقعك..." : "📍 تحديد موقعي الحالي"}
                </button>
                {pickupPin ? (
                  <button
                    type="button"
                    onClick={() => setPickupPin(null)}
                    className="min-h-11 rounded-xl border border-gray-300 bg-white px-4 text-sm font-bold text-gray-700 transition hover:bg-gray-50"
                  >
                    إزالة الموقع الدقيق
                  </button>
                ) : null}
              </div>
              {pickupPin ? (
                <p dir="ltr" className="mt-3 text-left text-sm font-semibold text-teal-800">
                  {pickupPin.latitude.toFixed(6)}, {pickupPin.longitude.toFixed(6)}
                </p>
              ) : null}
              {pickupPinMessage ? (
                <p role="status" className="mt-3 text-xs leading-5 text-gray-600">
                  {pickupPinMessage}
                </p>
              ) : null}
            </div>
            <label
              htmlFor="pickup-details"
              className="mt-4 block text-xs font-semibold text-gray-600"
            >
              تفاصيل العنوان <span className="font-normal text-gray-400">(اختياري)</span>
              <input
                id="pickup-details"
                type="text"
                maxLength={300}
                value={formData.pickupDetails}
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    pickupDetails: event.target.value,
                  }))
                }
                placeholder="الشارع، رقم المبنى أو علامة مميزة"
                className="mt-2 min-h-12 w-full rounded-xl border border-gray-200 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
              />
            </label>
          </motion.section>

          <div className="relative z-10 -my-1 flex justify-center">
            <motion.button
              type="button"
              aria-label="تبديل منطقتي الاستلام والتسليم"
              onClick={swapAreas}
              whileHover={{ rotate: 180, scale: 1.05 }}
              whileTap={{ scale: 0.92 }}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-gray-100 bg-white text-teal-700 shadow-md transition hover:bg-teal-50"
            >
              <ArrowUpDown aria-hidden="true" className="h-5 w-5" />
            </motion.button>
          </div>

          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            aria-labelledby="dropoff-heading"
            className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                <PackageCheck aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <h2 id="dropoff-heading" className="font-extrabold text-gray-900">
                  مكان التسليم
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  اختر وجهة وصول طلبك
                </p>
              </div>
            </div>
            <SearchableSelect
              id="dropoff-area"
              label="منطقة التسليم"
              placeholder={isLoadingAreas ? "جارٍ تحميل المناطق..." : "ابحث عن منطقة"}
              value={formData.dropoffAreaId}
              query={areaSearches.dropoff}
              forceOpen={gpsSuggestion?.kind === "dropoff"}
              isOpen={openAreaPicker === "dropoff"}
              options={options}
              disabled={isLoadingAreas || areas.length === 0}
              isLocating={locating === "dropoff"}
              locateDisabled={
                locating !== null ||
                (gpsUsedFor !== null && gpsUsedFor !== "dropoff")
              }
              locateDisabledHint={
                locating !== null && locating !== "dropoff"
                  ? "جارٍ تحديد الموقع في المكان الآخر."
                  : gpsUsedFor !== null && gpsUsedFor !== "dropoff"
                    ? "لقد استخدمت تحديد الموقع بالفعل في الوجهة الأخرى."
                    : undefined
              }
              hasGpsSuggestion={gpsUsedFor === "dropoff"}
              message={locationMessages.dropoff}
              onChange={(value) => updateArea("dropoff", value)}
              onQueryChange={(query, source) =>
                updateAreaSearch("dropoff", query, source)
              }
              onOpenChange={(isOpen) =>
                setOpenAreaPicker(isOpen ? "dropoff" : null)
              }
              onLocate={() => locateArea("dropoff")}
              onClearGps={() => clearGpsSuggestion("dropoff")}
            />
            <label
              htmlFor="dropoff-details"
              className="mt-4 block text-xs font-semibold text-gray-600"
            >
              تفاصيل العنوان <span className="font-normal text-gray-400">(اختياري)</span>
              <input
                id="dropoff-details"
                type="text"
                maxLength={300}
                value={formData.dropoffDetails}
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    dropoffDetails: event.target.value,
                  }))
                }
                placeholder="الشارع، رقم المبنى أو علامة مميزة"
                className="mt-2 min-h-12 w-full rounded-xl border border-gray-200 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
              />
            </label>
          </motion.section>

          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
            <label
              htmlFor="order-details"
              className="mb-2 block text-sm font-bold text-gray-800"
            >
              ملاحظات إضافية{" "}
              <span className="font-normal text-gray-400">(اختياري)</span>
            </label>
            <textarea
              id="order-details"
              maxLength={2000}
              rows={3}
              placeholder="اكتب أي تفاصيل تساعد المندوب..."
              value={formData.orderDetails}
              onChange={(event) =>
                setFormData((current) => ({
                  ...current,
                  orderDetails: event.target.value,
                }))
              }
              className="w-full resize-y rounded-xl border border-gray-200 p-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
            />
          </section>

          {formError && (
            <p
              role="alert"
              className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm font-semibold text-red-800"
            >
              {formError}
            </p>
          )}

          <div className="flex items-center justify-center gap-2 py-1 text-xs text-gray-500">
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-600" />
            راجع بيانات الاستلام والتسليم قبل إرسال الطلب
          </div>
        </form>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200/80 bg-white/95 px-4 pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur-md [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-2xl">
          <button
            type="submit"
            form="create-order-form"
            disabled={
              isSubmitting ||
                isLocatingPickupPin ||
              !hasBothAreas ||
              currentFareQuote?.status !== "available"
            }
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 px-5 text-base font-extrabold text-white shadow-md shadow-orange-500/20 transition hover:bg-orange-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-gray-300 disabled:shadow-none"
          >
            {isSubmitting ? (
              <>
                <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
                جارٍ إنشاء الطلب...
              </>
            ) : (
              <>
                إنشاء الطلب
                <Send aria-hidden="true" className="h-5 w-5" />
              </>
            )}
          </button>
          <p className="mt-2 text-center text-[11px] text-gray-400">
            {!hasBothAreas
              ? "اختر منطقتي الاستلام والتسليم لإكمال الطلب"
              : currentFareQuote?.status === "available"
                ? "يمكنك إرسال الطلب الآن"
                : currentFareQuote?.status === "unavailable"
                  ? "لا يمكن إنشاء الطلب بهذه المناطق حاليًا"
                  : "جارٍ تجهيز بيانات الرحلة..."}
          </p>
        </div>
      </div>
    </main>
  );
}
