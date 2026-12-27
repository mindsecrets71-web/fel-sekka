"use client";

import { motion } from "framer-motion";
import {
  ArrowUpDown,
  Check,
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
import {
  getCustomerOrderStatusLabel,
  isActiveCustomerOrderStatus,
} from "@/lib/order-workflow";

type Area = {
  id: number;
  nameAr: string;
};
type LocationKind = "pickup" | "dropoff";
type PickupMethod = "area" | "gps";
type LocationState = "neutral" | "success" | "error";
type AreaSearch = Record<LocationKind, string>;
type LocationMessage = {
  kind: "success" | "error";
  text: string;
} | null;
type GpsSuggestion = {
  kind: LocationKind;
  query: string;
};
type ActiveOrderSummary = {
  id: string;
  orderNumber: string;
  status: { code: string; nameAr: string; isFinal?: boolean };
};
type FareQuote =
  | { pairKey: string; status: "loading" }
  | { pairKey: string; status: "available"; priceEgp: string }
  | { pairKey: string; status: "unavailable"; message: string };
const SUEZ_GOVERNORATE_NAME = "السويس";
const idempotencyStorageKey = "fel-sekka:create-order";
const locationStateClasses: Record<
  LocationState,
  { header: string; selectedTab: string; panel: string; action: string; location: string }
> = {
  neutral: {
    header: "bg-gray-100 text-gray-500",
    selectedTab: "border-gray-300 bg-white text-gray-700 shadow-sm",
    panel: "border-gray-200 bg-gray-50",
    action: "bg-gray-700 hover:bg-gray-800",
    location: "text-gray-700",
  },
  success: {
    header: "bg-emerald-50 text-emerald-700",
    selectedTab: "border-emerald-500 bg-emerald-50 text-emerald-800",
    panel: "border-emerald-100 bg-emerald-50/60",
    action: "bg-emerald-700 hover:bg-emerald-800",
    location: "text-emerald-800",
  },
  error: {
    header: "bg-red-50 text-red-700",
    selectedTab: "border-red-500 bg-red-50 text-red-800",
    panel: "border-red-100 bg-red-50",
    action: "bg-red-600 hover:bg-red-700",
    location: "text-red-700",
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function geolocationErrorMessage(error: GeolocationPositionError) {
  if (error.code === error.PERMISSION_DENIED) {
    return "يرجى السماح بالوصول إلى الموقع من إعدادات المتصفح. إذا سبق أن رفضت الإذن، أعد تعيينه من إعدادات الموقع في المتصفح.";
  }
  if (error.code === error.POSITION_UNAVAILABLE) {
    return "خدمة الموقع غير مفعلة على الجهاز";
  }
  if (error.code === error.TIMEOUT) {
    return "انتهت مهلة تحديد الموقع، حاول مرة أخرى";
  }
  return "تعذر تحديد موقعك. يمكنك اختيار المنطقة يدويًا.";
}

function normalizeAreaName(value: string) {
  return value
    .normalize("NFC")
    .toLocaleLowerCase("ar")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/\s+/g, " ")
    .trim();
}

function isCustomerOrderListEntry(
  value: unknown,
): value is ActiveOrderSummary {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.orderNumber === "string" &&
    isRecord(value.status) &&
    typeof value.status.code === "string" &&
    typeof value.status.nameAr === "string" &&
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
  const [activeOrderSummary, setActiveOrderSummary] =
    useState<ActiveOrderSummary | null>(null);
  const [activeOrderError, setActiveOrderError] = useState("");
  const [activeOrderCheckAttempt, setActiveOrderCheckAttempt] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [locating, setLocating] = useState<LocationKind | null>(null);
  const [pickupPin, setPickupPin] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [pickupMethod, setPickupMethod] = useState<PickupMethod>("area");
  const [dropoffMethod, setDropoffMethod] = useState<PickupMethod>("area");
  const [gpsPickupAreaId, setGpsPickupAreaId] = useState<number | null>(null);
  const [gpsDropoffAreaId, setGpsDropoffAreaId] = useState<number | null>(null);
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
  const [promoActive, setPromoActive] = useState(false);
  const [formError, setFormError] = useState("");
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [pickupTouched, setPickupTouched] = useState(false);
  const [dropoffTouched, setDropoffTouched] = useState(false);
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
    () =>
      areas.map((area) => ({
        value: area.id,
        label: area.nameAr,
        searchTerms: [
          area.nameAr,
          normalizeAreaName(area.nameAr),
          area.nameAr.includes("السويس") ? "suez" : "",
          area.nameAr.includes("حسين") ? "abu hussein abou hussein" : "",
        ],
      })),
    [areas],
  );
  const gpsUsedFor = gpsSuggestion?.kind ?? null;
  const hasPickupGpsLocation =
    pickupPin !== null ||
    gpsUsedFor === "pickup" ||
    (formData.pickupLat !== null && formData.pickupLng !== null);
  const hasDropoffGpsLocation =
    gpsUsedFor === "dropoff" ||
    (formData.dropoffLat !== null && formData.dropoffLng !== null);
  const pickupGpsInUse =
    hasPickupGpsLocation || isLocatingPickupPin || locating === "pickup";
  const dropoffGpsInUse =
    hasDropoffGpsLocation || locating === "dropoff";
  const manualPickupArea = areas.find((area) => area.id === formData.pickupAreaId) ?? null;
  const gpsPickupArea = areas.find((area) => area.id === gpsPickupAreaId) ?? null;
  const pickupArea = pickupMethod === "gps" ? gpsPickupArea : manualPickupArea;
  const dropoffArea =
    dropoffMethod === "gps"
      ? areas.find((area) => area.id === gpsDropoffAreaId) ?? null
      : areas.find((area) => area.id === formData.dropoffAreaId) ?? null;
  const hasPickupLocation =
    pickupMethod === "gps" ? pickupPin !== null : formData.pickupAreaId !== null;
  const hasDropoffLocation =
    dropoffMethod === "gps"
      ? formData.dropoffLat !== null && formData.dropoffLng !== null
      : formData.dropoffAreaId !== null;
  const pickupIsComplete = hasPickupLocation;
  const dropoffIsComplete = hasDropoffLocation;
  const pickupHasError =
    !pickupIsComplete &&
    (locationMessages.pickup !== null ||
      ((pickupTouched || hasAttemptedSubmit) && !isLocatingPickupPin));
  const dropoffHasError =
    !dropoffIsComplete &&
    (locationMessages.dropoff !== null ||
      ((dropoffTouched || hasAttemptedSubmit) && locating !== "dropoff"));
  const pickupState: LocationState = pickupIsComplete
    ? "success"
    : pickupHasError
      ? "error"
      : "neutral";
  const dropoffState: LocationState = dropoffIsComplete
    ? "success"
    : dropoffHasError
      ? "error"
      : "neutral";
  const pickupTone = pickupState === "success" ? "green" : pickupState;
  const dropoffTone = dropoffState === "success" ? "green" : dropoffState;
  const farePairKey =
    hasPickupLocation && hasDropoffLocation
      ? `${pickupMethod === "gps" ? `gps:${pickupPin?.latitude},${pickupPin?.longitude}` : `area:${pickupArea?.id ?? formData.pickupAreaId}`}:${dropoffMethod === "gps" ? `gps:${formData.dropoffLat},${formData.dropoffLng}` : `area:${dropoffArea?.id ?? formData.dropoffAreaId}`}`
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
    fetch("/api/promo", { cache: "no-store" })
      .then((response) => response.json())
      .then((value: unknown) => {
        if (
          typeof value === "object" &&
          value !== null &&
          "active" in value &&
          typeof value.active === "boolean"
        ) {
          setPromoActive(value.active);
        }
      })
      .catch(() => setPromoActive(false));
  }, []);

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

        const activeOrder =
          data.orders.find((order) =>
            isActiveCustomerOrderStatus(order.status.code),
          ) ?? null;
        const hasActive = activeOrder !== null;
        if (!controller.signal.aborted) {
          setHasActiveOrder(hasActive);
          setActiveOrderSummary(activeOrder);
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
      return;
    }

    const controller = new AbortController();
    const pairKey = farePairKey;

    const timer = window.setTimeout(() => {
      setFareQuote({ pairKey, status: "loading" });
      async function loadFareQuote() {
        try {
          const query = new URLSearchParams({
            ...(pickupArea?.id ? { pickupAreaId: String(pickupArea.id) } : {}),
            ...(dropoffArea?.id ? { dropoffAreaId: String(dropoffArea.id) } : {}),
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
  }, [farePairKey, pickupArea?.id, dropoffArea?.id]);

  const updateArea = useCallback(
    (kind: LocationKind, areaId: number | null) => {
      locationRequestId.current[kind] += 1;
      if (areaId !== null) {
        if (kind === "pickup") setPickupTouched(true);
        else setDropoffTouched(true);
      } else {
        if (kind === "pickup") setPickupTouched(false);
        else setDropoffTouched(false);
      }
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
    if (source === "input") {
      setHasAttemptedSubmit(false);
      if (kind === "pickup") setPickupTouched(false);
      else setDropoffTouched(false);
      setLocationMessages((current) => ({
        ...current,
        [kind]: null,
      }));
    }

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
    if (kind === "pickup") setPickupTouched(true);
    else setDropoffTouched(true);
    locationRequestId.current[kind] += 1;
    setLocating((current) => (current === kind ? null : current));
    if (kind === "pickup") setGpsPickupAreaId(null);
    else setGpsDropoffAreaId(null);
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

  const fallBackToManualArea = useCallback(
    (kind: LocationKind, message: string) => {
      locationRequestId.current[kind] += 1;
      setLocating((current) => (current === kind ? null : current));
      setOpenAreaPicker(kind);
      setLocationMessages((current) => ({
        ...current,
        [kind]: { kind: "error", text: message },
      }));
      setGpsSuggestion((current) => (current?.kind === kind ? null : current));
      setFormData((current) =>
        kind === "pickup"
          ? { ...current, pickupLat: null, pickupLng: null }
          : { ...current, dropoffLat: null, dropoffLng: null },
      );
      setFormError("");

      if (kind === "pickup") {
        setPickupTouched(true);
        setPickupMethod("area");
        setPickupPin(null);
        setGpsPickupAreaId(null);
        setIsLocatingPickupPin(false);
        setPickupPinMessage("");
      } else {
        setDropoffTouched(true);
        setDropoffMethod("area");
        setGpsDropoffAreaId(null);
      }
    },
    [],
  );

  const locateArea = useCallback(
    (kind: LocationKind) => {
      if (kind === "pickup" && dropoffGpsInUse) {
        setLocationMessages((current) => ({
          ...current,
          pickup: {
            kind: "error",
            text: "تم تحديد موقعك في التسليم. اختر منطقة الاستلام من القائمة.",
          },
        }));
        return;
      }
      if (kind === "dropoff" && pickupGpsInUse) {
        setLocationMessages((current) => ({
          ...current,
          dropoff: {
            kind: "error",
            text: "تم تحديد موقعك في الاستلام. اختر منطقة التسليم من القائمة.",
          },
        }));
        return;
      }
      if (!window.isSecureContext) {
        fallBackToManualArea(
          kind,
          "تحديد الموقع يتطلب اتصالًا آمنًا (HTTPS). اختر المنطقة يدويًا.",
        );
        return;
      }
      if (!navigator.geolocation) {
        fallBackToManualArea(
          kind,
          "المتصفح لا يدعم تحديد الموقع. اختر المنطقة يدويًا.",
        );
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

            const candidateNames = new Set(
              [
                ...(typeof result.areaName === "string" ? [result.areaName] : []),
                ...result.candidates,
              ].map(normalizeAreaName),
            );
            const matchedArea =
              areas.find((area) => candidateNames.has(normalizeAreaName(area.nameAr))) ??
              null;
            if (kind === "dropoff") setGpsDropoffAreaId(matchedArea?.id ?? null);
            setLocationMessages((current) => ({
              ...current,
              [kind]: {
                kind: "success",
                text: matchedArea
                  ? `تم تحديد الموقع — ${matchedArea.nameAr}`
                  : "تم تحديد الموقع",
              },
            }));
          } catch {
            if (locationRequestId.current[kind] === requestId) {
              setLocationMessages((current) => ({
                ...current,
                [kind]: { kind: "success", text: "تم تحديد الموقع" },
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
          fallBackToManualArea(kind, geolocationErrorMessage(error));
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
      );
    },
    [areas, dropoffGpsInUse, fallBackToManualArea, pickupGpsInUse],
  );

  function swapAreas() {
    locationRequestId.current.pickup += 1;
    locationRequestId.current.dropoff += 1;
    setLocating(null);
    setIsLocatingPickupPin(false);
    const pickupAreaIdToSwap = pickupArea?.id ?? null;
    const pickupLatToSwap =
      pickupMethod === "gps" ? pickupPin?.latitude ?? null : formData.pickupLat;
    const pickupLngToSwap =
      pickupMethod === "gps" ? pickupPin?.longitude ?? null : formData.pickupLng;
    setPickupPin(null);
    setPickupMethod("area");
    setGpsPickupAreaId(null);
    setGpsDropoffAreaId(null);
    setPickupPinMessage("");
    setFormData((current) => ({
      ...current,
      pickupAreaId: current.dropoffAreaId,
      pickupDetails: current.dropoffDetails,
      pickupLat: current.dropoffLat,
      pickupLng: current.dropoffLng,
      dropoffAreaId: pickupAreaIdToSwap,
      dropoffDetails: current.pickupDetails,
      dropoffLat: pickupLatToSwap,
      dropoffLng: pickupLngToSwap,
    }));
    setAreaSearches((current) => ({
      pickup: current.dropoff,
      dropoff:
        pickupMethod === "gps"
          ? gpsPickupArea?.nameAr ?? ""
          : current.pickup,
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

  function selectPickupMethod(method: PickupMethod) {
    setPickupTouched(true);
    if (method === "gps" && dropoffGpsInUse) {
      setPickupPinMessage(
        "تم تحديد موقعك في التسليم. أزل الموقع منه أولًا لتحديد موقع الاستلام.",
      );
      return;
    }

    setPickupMethod(method);
    setFormError("");

    if (method === "area") {
      if (gpsSuggestion?.kind === "pickup") {
        clearGpsSuggestion("pickup");
      }
      locationRequestId.current.pickup += 1;
      setIsLocatingPickupPin(false);
      setPickupPin(null);
      setGpsPickupAreaId(null);
      setPickupPinMessage("");
      setFormData((current) => ({
        ...current,
        pickupLat: null,
        pickupLng: null,
      }));
      return;
    }

    if (!pickupPin && !isLocatingPickupPin) {
      locatePickupPin();
    }
  }

  function selectDropoffMethod(method: PickupMethod) {
    setDropoffTouched(true);
    if (method === "gps" && pickupGpsInUse) {
      setLocationMessages((current) => ({
        ...current,
        dropoff: {
          kind: "error",
          text: "تم تحديد موقعك في الاستلام. اختر منطقة التسليم من القائمة.",
        },
      }));
      return;
    }

    setDropoffMethod(method);
    setFormError("");
    if (method === "area") {
      locationRequestId.current.dropoff += 1;
      setLocating(null);
      setGpsDropoffAreaId(null);
      setLocationMessages((current) => ({ ...current, dropoff: null }));
      setFormData((current) => ({
        ...current,
        dropoffLat: null,
        dropoffLng: null,
      }));
      return;
    }
    if (
      method === "gps" &&
      !hasDropoffGpsLocation &&
      locating !== "dropoff"
    ) {
      locateArea("dropoff");
    }
  }

  function locatePickupPin() {
    if (dropoffGpsInUse) {
      setPickupPinMessage(
        "تم تحديد موقعك في التسليم. أزل الموقع منه أولًا لتحديد موقع الاستلام.",
      );
      return;
    }

    const requestId = locationRequestId.current.pickup + 1;
    locationRequestId.current.pickup = requestId;
    setPickupMethod("gps");
    setGpsPickupAreaId(null);
    setPickupPin(null);
    setPickupPinMessage("");
    setLocationMessages((current) => ({ ...current, pickup: null }));
    setIsLocatingPickupPin(false);
    setGpsSuggestion((current) =>
      current?.kind === "pickup" ? null : current,
    );
    setFormData((current) => ({
      ...current,
      pickupLat: null,
      pickupLng: null,
    }));

    if (!window.isSecureContext) {
      fallBackToManualArea(
        "pickup",
        "تحديد الموقع يتطلب اتصالًا آمنًا (HTTPS). اختر المنطقة يدويًا.",
      );
      return;
    }

    if (!navigator.geolocation) {
      fallBackToManualArea(
        "pickup",
        "المتصفح لا يدعم تحديد الموقع. اختر المنطقة يدويًا.",
      );
      return;
    }

    setIsLocatingPickupPin(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        if (locationRequestId.current.pickup !== requestId) return;

        const pin = { latitude: coords.latitude, longitude: coords.longitude };
        setPickupPin(pin);
        try {
          const query = new URLSearchParams({
            lat: String(coords.latitude),
            lng: String(coords.longitude),
          });
          const response = await fetch(`/api/geocode?${query.toString()}`, {
            cache: "no-store",
          });
          const result: unknown = await response.json().catch(() => null);

          if (locationRequestId.current.pickup !== requestId) return;
          if (!response.ok) {
            const message =
              isRecord(result) && typeof result.error === "string"
                ? result.error
                : "تعذر ربط موقعك بمنطقة خدمة.";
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

          const candidates = [
            ...(typeof result.areaName === "string" ? [result.areaName] : []),
            ...result.candidates,
          ].map(normalizeAreaName);
          const candidateNames = new Set(candidates);
          const matchedArea =
            areas.find((area) => candidateNames.has(normalizeAreaName(area.nameAr))) ??
            null;

          if (locationRequestId.current.pickup !== requestId) return;
          setGpsPickupAreaId(matchedArea?.id ?? null);
          setPickupPinMessage(
            matchedArea
              ? `منطقة الخدمة: ${matchedArea.nameAr}`
              : "تم تحديد موقعك، لكن تعذر مطابقته بمنطقة خدمة. اختر منطقة الاستلام يدويًا.",
          );
        } catch (error) {
          if (locationRequestId.current.pickup === requestId) {
            setGpsPickupAreaId(null);
            setPickupPinMessage(
              error instanceof Error
                ? `تم تحديد موقعك، لكن تعذر مطابقة المنطقة: ${error.message}`
                : "تم تحديد موقعك، لكن تعذر مطابقة المنطقة.",
            );
          }
        } finally {
          if (locationRequestId.current.pickup === requestId) {
            setIsLocatingPickupPin(false);
          }
        }
      },
      (error) => {
        if (locationRequestId.current.pickup !== requestId) return;
        fallBackToManualArea("pickup", geolocationErrorMessage(error));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }

  function clearPickupPin() {
    setPickupTouched(true);
    locationRequestId.current.pickup += 1;
    setIsLocatingPickupPin(false);
    setPickupPin(null);
    setGpsPickupAreaId(null);
    setPickupPinMessage("");
    setFormData((current) => ({
      ...current,
      pickupLat: null,
      pickupLng: null,
    }));
  }

  function removePickupGpsLocation() {
    if (gpsSuggestion?.kind === "pickup") {
      clearGpsSuggestion("pickup");
      setPickupMethod("area");
      setPickupPin(null);
      setGpsPickupAreaId(null);
      setPickupPinMessage("");
      return;
    }

    clearPickupPin();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setHasAttemptedSubmit(true);

    if (hasActiveOrder) {
      setFormError("لديك طلب قيد التنفيذ. يرجى الانتظار حتى يكتمل أو يتم إلغاؤه.");
      return;
    }
    if (!hasPickupLocation || !hasDropoffLocation) {
      setPickupTouched(true);
      setDropoffTouched(true);
      setLocationMessages((current) => ({
        pickup: !hasPickupLocation
          ? { kind: "error", text: "اختر منطقة الاستلام لإكمال الطلب." }
          : current.pickup,
        dropoff: !hasDropoffLocation
          ? { kind: "error", text: "اختر منطقة التسليم لإكمال الطلب." }
          : current.dropoff,
      }));
      setFormError("حدد الاستلام والتسليم عبر GPS أو منطقة لكل منهما.");
      return;
    }
    if (pickupPin !== null && formData.dropoffLat !== null && formData.dropoffLng !== null) {
      setFormError("لا يمكن تحديد GPS في الاستلام والتسليم معًا. أزل أحد الموقعين واستخدم منطقة للقسم الآخر.");
      return;
    }
    if (isLocatingPickupPin) {
      setFormError("جارٍ تحديد منطقة الاستلام، حاول مرة أخرى بعد لحظات.");
      return;
    }
    if (pickupMethod === "area" && pickupArea === null) {
      setFormError(
        "اختر منطقة استلام متاحة.",
      );
      return;
    }
    if (!currentFareQuote || currentFareQuote.status !== "available") {
      setFormError(
        currentFareQuote?.status === "unavailable"
          ? currentFareQuote.message
          : "لم تكتمل بيانات الرحلة بعد. حاول مرة أخرى.",
      );
      return;
    }

    locationRequestId.current.pickup += 1;
    locationRequestId.current.dropoff += 1;
    setLocating(null);
    setIsSubmitting(true);
    try {
      const expectedFarePriceEgp = currentFareQuote.priceEgp;
      const pickupLat =
        pickupMethod === "gps" ? pickupPin?.latitude ?? null : formData.pickupLat;
      const pickupLng =
        pickupMethod === "gps" ? pickupPin?.longitude ?? null : formData.pickupLng;
      const submissionData = {
        ...formData,
        pickupAreaId: pickupArea?.id ?? null,
        dropoffAreaId: dropoffArea?.id ?? null,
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
              onClick={() => {
                setIsCheckingActiveOrder(true);
                setActiveOrderError("");
                setActiveOrderCheckAttempt((attempt) => attempt + 1);
              }}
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
            لديك طلب بحالة{" "}
            {activeOrderSummary
              ? getCustomerOrderStatusLabel(activeOrderSummary.status.code) ??
                activeOrderSummary.status.nameAr
              : "قيد التنفيذ"}
            {activeOrderSummary?.orderNumber ? (
              <>
                {" "}— رقم الطلب{" "}
                <span dir="ltr" className="font-extrabold text-gray-900">
                  {activeOrderSummary.orderNumber.replace(/^ORD-/i, "")}
                </span>
              </>
            ) : null}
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
          {promoActive && (
            <div className="rounded-2xl border border-orange-200 bg-gradient-to-l from-orange-50 to-amber-50 p-4 text-center text-sm font-black text-orange-900">
              🎉 خصم 50% على أي طلب — العرض لمدة أسبوع فقط!
            </div>
          )}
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
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${locationStateClasses[pickupState].header}`}>
                <MapPin aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <h2 id="pickup-heading" className="font-extrabold text-gray-900">
                  مكان الاستلام
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  اختر منطقة أو حدد موقعك الحالي
                </p>
              </div>
            </div>
            {dropoffGpsInUse ? (
              <p role="status" className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                {hasDropoffGpsLocation
                  ? "تم تحديد موقعك في التسليم. اختر منطقة الاستلام من القائمة."
                  : "جارٍ تحديد موقعك في التسليم. اختر منطقة الاستلام من القائمة."}
              </p>
            ) : null}
            <div
              role="group"
              aria-label="طريقة تحديد مكان الاستلام"
              className="mb-4 grid grid-cols-2 gap-2"
            >
              {([
                ["area", "اختيار منطقة"],
                ["gps", "موقعي الحالي"],
              ] as const).map(([method, label]) => {
                const selected = pickupMethod === method;
                return (
                  <button
                    key={method}
                    type="button"
                    aria-pressed={selected}
                    disabled={method === "gps" && dropoffGpsInUse}
                    onClick={() => selectPickupMethod(method)}
                    className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gray-200 disabled:cursor-not-allowed disabled:opacity-50 ${
                      selected
                        ? locationStateClasses[pickupState].selectedTab
                        : "border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    {method === "gps" ? (
                      <MapPin aria-hidden="true" className="h-4 w-4" />
                    ) : null}
                    <span>{label}</span>
                    {selected ? <Check aria-hidden="true" className="h-4 w-4" /> : null}
                  </button>
                );
              })}
            </div>
            {pickupMethod === "area" ? (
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
                hasGpsSuggestion={gpsUsedFor === "pickup"}
                message={locationMessages.pickup}
                tone={pickupTone}
                showLocateButton={false}
                onChange={(value) => updateArea("pickup", value)}
                onQueryChange={(query, source) =>
                  updateAreaSearch("pickup", query, source)
                }
                onOpenChange={(isOpen) =>
                  setOpenAreaPicker(isOpen ? "pickup" : null)
                }
                onClearGps={() => clearGpsSuggestion("pickup")}
              />
            ) : (
              <div className={`rounded-xl border p-4 ${locationStateClasses[pickupState].panel}`}>
                <p className="text-sm font-bold text-gray-800">
                  تحديد موقع الاستلام بدقة <span className="font-normal text-gray-500">(اختياري)</span>
                </p>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={locatePickupPin}
                    disabled={
                      isLocatingPickupPin ||
                      dropoffGpsInUse ||
                      isLoadingAreas ||
                      areas.length === 0
                    }
                    className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition disabled:cursor-wait disabled:opacity-60 ${locationStateClasses[pickupState].action}`}
                  >
                    {isLocatingPickupPin ? (
                      <>
                        <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                        جاري تحديد موقعك...
                      </>
                    ) : (
                      "📍 تحديد موقعي الحالي"
                    )}
                  </button>
                </div>
                {pickupPin ? (
                  <div className="mt-3 space-y-1">
                    <p dir="ltr" className={`text-left text-sm font-semibold ${locationStateClasses[pickupState].location}`}>
                      {pickupPin.latitude.toFixed(6)}, {pickupPin.longitude.toFixed(6)}
                    </p>
                    {gpsPickupArea ? (
                      <p className={`text-xs ${locationStateClasses[pickupState].location}`}>
                        منطقة الخدمة: {gpsPickupArea.nameAr}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {pickupPinMessage ? (
                  <p role="status" className={`mt-3 text-xs leading-5 ${locationStateClasses[pickupState].location}`}>
                    {pickupPinMessage}
                  </p>
                ) : null}
                {!pickupPin && pickupTouched && !isLocatingPickupPin ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={locatePickupPin}
                      className="min-h-10 rounded-lg border border-red-200 bg-white px-3 text-sm font-bold text-red-700"
                    >
                      إعادة المحاولة
                    </button>
                    <button
                      type="button"
                      onClick={() => selectPickupMethod("area")}
                      className="min-h-10 rounded-lg border border-red-200 bg-white px-3 text-sm font-bold text-red-700"
                    >
                      اختيار منطقة من القائمة
                    </button>
                  </div>
                ) : null}
              </div>
            )}
            {pickupMethod === "area" &&
            hasPickupGpsLocation &&
            formData.pickupLat !== null &&
            formData.pickupLng !== null ? (
              <p dir="ltr" className={`mt-3 text-left text-sm font-semibold ${locationStateClasses[pickupState].location}`}>
                {formData.pickupLat.toFixed(6)}, {formData.pickupLng.toFixed(6)}
              </p>
            ) : null}
            {hasPickupGpsLocation ? (
              <button
                type="button"
                onClick={removePickupGpsLocation}
                className="mt-3 min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                إزالة موقع الاستلام
              </button>
            ) : null}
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
                className="mt-2 min-h-12 w-full rounded-xl border border-gray-200 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-gray-400 focus:ring-4 focus:ring-gray-100"
              />
            </label>
          </motion.section>

          <div className="relative z-10 -my-1 flex justify-center">
            <motion.button
              type="button"
              aria-label="تبديل منطقتي الاستلام والتسليم"
              onClick={swapAreas}
              disabled={isLocatingPickupPin}
              whileHover={{ rotate: 180, scale: 1.05 }}
              whileTap={{ scale: 0.92 }}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-gray-100 bg-white text-emerald-700 shadow-md transition hover:bg-emerald-50 disabled:cursor-wait disabled:opacity-60"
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
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${locationStateClasses[dropoffState].header}`}>
                <PackageCheck aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <h2 id="dropoff-heading" className="font-extrabold text-gray-900">
                  مكان التسليم
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  اختر منطقة أو حدد موقعك الحالي
                </p>
              </div>
            </div>
            {pickupGpsInUse ? (
              <p role="status" className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                {hasPickupGpsLocation
                  ? "تم تحديد موقعك في الاستلام. اختر منطقة التسليم من القائمة."
                  : "جارٍ تحديد موقعك في الاستلام. اختر منطقة التسليم من القائمة."}
              </p>
            ) : null}
            <div
              role="group"
              aria-label="طريقة تحديد مكان التسليم"
              className="mb-4 grid grid-cols-2 gap-2"
            >
              {([
                ["area", "اختيار منطقة"],
                ["gps", "موقعي الحالي"],
              ] as const).map(([method, label]) => {
                const selected = dropoffMethod === method;
                return (
                  <button
                    key={method}
                    type="button"
                    aria-pressed={selected}
                    disabled={method === "gps" && pickupGpsInUse}
                    onClick={() => selectDropoffMethod(method)}
                    className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gray-200 disabled:cursor-not-allowed disabled:opacity-50 ${
                      selected
                        ? locationStateClasses[dropoffState].selectedTab
                        : "border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    {method === "gps" ? (
                      <MapPin aria-hidden="true" className="h-4 w-4" />
                    ) : null}
                    <span>{label}</span>
                    {selected ? <Check aria-hidden="true" className="h-4 w-4" /> : null}
                  </button>
                );
              })}
            </div>
            {dropoffMethod === "area" ? (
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
                hasGpsSuggestion={gpsUsedFor === "dropoff"}
                message={locationMessages.dropoff}
                tone={dropoffTone}
                showLocateButton={false}
                onChange={(value) => updateArea("dropoff", value)}
                onQueryChange={(query, source) =>
                  updateAreaSearch("dropoff", query, source)
                }
                onOpenChange={(isOpen) =>
                  setOpenAreaPicker(isOpen ? "dropoff" : null)
                }
                onClearGps={() => clearGpsSuggestion("dropoff")}
              />
            ) : null}
            {dropoffMethod === "gps" || hasDropoffGpsLocation || locating === "dropoff" ? (
              <div className={`mt-3 rounded-xl border p-4 ${locationStateClasses[dropoffState].panel}`}>
                <p className="text-sm font-bold text-gray-800">
                  تحديد موقع التسليم بدقة <span className="font-normal text-gray-500">(اختياري)</span>
                </p>
                {dropoffMethod === "gps" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => locateArea("dropoff")}
                      disabled={locating === "dropoff" || pickupGpsInUse}
                      className={`mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition disabled:cursor-wait disabled:opacity-60 ${locationStateClasses[dropoffState].action}`}
                    >
                      {locating === "dropoff" ? (
                        <>
                          <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                          جاري تحديد موقعك...
                        </>
                      ) : hasDropoffGpsLocation
                        ? "إعادة تحديد موقعي"
                        : "📍 تحديد موقعي الحالي"}
                    </button>
                    {locationMessages.dropoff?.kind === "error" ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => locateArea("dropoff")}
                          className="min-h-10 rounded-lg border border-red-200 bg-white px-3 text-sm font-bold text-red-700"
                        >
                          إعادة المحاولة
                        </button>
                        <button
                          type="button"
                          onClick={() => selectDropoffMethod("area")}
                          className="min-h-10 rounded-lg border border-red-200 bg-white px-3 text-sm font-bold text-red-700"
                        >
                          اختيار منطقة من القائمة
                        </button>
                      </div>
                    ) : null}
                    {locationMessages.dropoff ? (
                      <p
                        role={locationMessages.dropoff.kind === "error" ? "alert" : "status"}
                        className={`mt-3 text-xs leading-5 ${locationStateClasses[dropoffState].location}`}
                      >
                        {locationMessages.dropoff.text}
                      </p>
                    ) : null}
                  </>
                ) : null}
                {formData.dropoffLat !== null && formData.dropoffLng !== null ? (
                  <p dir="ltr" className={`mt-3 text-left text-sm font-semibold ${locationStateClasses[dropoffState].location}`}>
                    {formData.dropoffLat.toFixed(6)}, {formData.dropoffLng.toFixed(6)}
                  </p>
                ) : null}
              </div>
            ) : null}
            {hasDropoffGpsLocation || locating === "dropoff" ? (
              <button
                type="button"
                onClick={() => {
                  clearGpsSuggestion("dropoff");
                  setDropoffMethod("area");
                }}
                className="mt-3 min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                {locating === "dropoff" ? "إلغاء تحديد الموقع" : "إزالة موقع التسليم"}
              </button>
            ) : null}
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
                className="mt-2 min-h-12 w-full rounded-xl border border-gray-200 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-gray-400 focus:ring-4 focus:ring-gray-100"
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
              locating === "dropoff" ||
              !hasPickupLocation ||
              !hasDropoffLocation ||
              (pickupPin !== null &&
                formData.dropoffLat !== null &&
                formData.dropoffLng !== null)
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
        </div>
      </div>
    </main>
  );
}
