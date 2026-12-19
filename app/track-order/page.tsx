"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Clock3,
  MapPin,
  PackageCheck,
  Phone,
  Scooter,
  Star,
  X,
} from "lucide-react";
import {
  canSubmitOrderRating,
  CUSTOMER_ORDER_STATUS_STEPS,
  getCustomerOrderStageIndex,
  getCustomerOrderStatusLabel,
  isActiveCustomerOrderStatus,
} from "@/lib/order-workflow";
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";

type OrderStatus = { code: string; nameAr: string; isFinal?: boolean };
type OrderHistoryEntry = {
  createdAt: string;
  note: string | null;
  status: OrderStatus;
};
type DeliveryReport = {
  result: string;
  reasonCode: string | null;
  notes: string | null;
  createdAt: string;
  courier: { fullName: string; phone: string } | null;
};
type TrackedOrder = {
  id: string;
  orderNumber: string;
  createdAt: string;
  details: string | null;
  pickupGovernorateName: string;
  pickupAreaName: string | null;
  pickupAddress: string | null;
  pickupSource: string;
  dropoffGovernorateName: string;
  dropoffAreaName: string | null;
  dropoffAddress: string | null;
  dropoffSource: string;
  status: OrderStatus;
  history: OrderHistoryEntry[];
  deliveryReport: DeliveryReport | null;
  rating: { stars: number | null; comment: string | null; createdAt: string } | null;
};

const CUSTOMER_STEP_ICONS = [
  ClipboardCheck,
  Scooter,
  CheckCircle2,
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStatus(value: unknown): value is OrderStatus {
  return (
    isRecord(value) &&
    typeof value.code === "string" &&
    typeof value.nameAr === "string" &&
    (value.isFinal === undefined || typeof value.isFinal === "boolean")
  );
}

function isTrackedOrder(value: unknown): value is TrackedOrder {
  if (!isRecord(value)) return false;
  const nullableString = (item: unknown) => item === null || typeof item === "string";
  const deliveryReportValid =
    value.deliveryReport === null ||
    (isRecord(value.deliveryReport) &&
      typeof value.deliveryReport.result === "string" &&
      nullableString(value.deliveryReport.reasonCode) &&
      nullableString(value.deliveryReport.notes) &&
      typeof value.deliveryReport.createdAt === "string" &&
      (value.deliveryReport.courier === null ||
        (isRecord(value.deliveryReport.courier) &&
          typeof value.deliveryReport.courier.fullName === "string" &&
          typeof value.deliveryReport.courier.phone === "string")));
  const ratingValid =
    value.rating === null ||
    (isRecord(value.rating) &&
      (value.rating.stars === null || typeof value.rating.stars === "number") &&
      nullableString(value.rating.comment) &&
      typeof value.rating.createdAt === "string");

  return (
    typeof value.id === "string" &&
    typeof value.orderNumber === "string" &&
    typeof value.createdAt === "string" &&
    nullableString(value.details) &&
    typeof value.pickupGovernorateName === "string" &&
    nullableString(value.pickupAreaName) &&
    nullableString(value.pickupAddress) &&
    typeof value.pickupSource === "string" &&
    typeof value.dropoffGovernorateName === "string" &&
    nullableString(value.dropoffAreaName) &&
    nullableString(value.dropoffAddress) &&
    typeof value.dropoffSource === "string" &&
    isStatus(value.status) &&
    Array.isArray(value.history) &&
    value.history.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.createdAt === "string" &&
        nullableString(entry.note) &&
        isStatus(entry.status),
    ) &&
    deliveryReportValid &&
    ratingValid
  );
}

const deliveryReasonLabels: Record<string, string> = {
  CUSTOMER_UNREACHABLE: "العميل لا يرد",
  REFUSED: "رفض الاستلام",
  WRONG_ADDRESS: "عنوان خاطئ",
  RESCHEDULED: "تأجيل",
  OTHER: "سبب آخر",
};

function getDeliveryReasonText(report: DeliveryReport | null) {
  if (!report?.reasonCode) return null;
  const reason = deliveryReasonLabels[report.reasonCode] ?? report.reasonCode;
  return report.reasonCode === "OTHER" && report.notes
    ? `${reason}: ${report.notes}`
    : reason;
}

function parseOrderList(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.orders) || !value.orders.every(isTrackedOrder)) {
    throw new Error("تعذر قراءة قائمة الطلبات.");
  }
  return value.orders;
}

async function readError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  if (isRecord(body) && typeof body.error === "string") return body.error;
  return fallback;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatCustomerOrderNumber(orderNumber: string) {
  return orderNumber.replace(/^ORD-/i, "");
}

function getStatusBadgeClass(statusCode: string) {
  if (["cancelled", "rejected", "failed"].includes(statusCode)) {
    return "bg-red-100 text-red-700";
  }
  if (statusCode === "delivered") return "bg-emerald-100 text-emerald-700";
  if (statusCode === "received") return "bg-teal-100 text-teal-800";
  if (statusCode === "assigned") return "bg-teal-100 text-teal-800";
  if (statusCode === "awaiting_customer") return "bg-amber-100 text-amber-800";
  if (statusCode === "waiting_assignment") return "bg-amber-100 text-amber-800";
  return "bg-amber-100 text-amber-800";
}

function getCustomerStatusMessage(statusCode: string) {
  switch (statusCode) {
    case "waiting_assignment":
      return "جاري البحث عن مندوب...";
    case "assigned":
      return "بدأ المندوب استلام طلبك.";
    case "awaiting_customer":
      return "لم يتم التوصيل - في انتظار ردك";
    case "disputed":
      return "الطلب قيد مراجعة الاعتراض.";
    case "escalated":
      return "تم تصعيد الطلب للمراجعة.";
    case "failed":
      return "لم يتم التوصيل";
    case "received":
      return "تم استلام طلبك بنجاح، وسيتواصل معك المندوب لتأكيد التفاصيل.";
    case "delivered":
      return "تم توصيل طلبك بنجاح، شكرًا لاستخدامك فالسكة.";
    default:
      return null;
  }
}

function OrderRoute({ order, compact = false }: { order: TrackedOrder; compact?: boolean }) {
  const pointClass = compact ? "p-3" : "p-4";
  const titleClass = compact ? "text-sm" : "text-base";

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className={`flex min-w-0 items-start gap-3 rounded-xl bg-teal-50 ${pointClass}`}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm">
          <MapPin aria-hidden="true" className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold text-teal-800">منطقة الاستلام</p>
          <p className={`mt-1 truncate font-extrabold text-gray-900 ${titleClass}`}>
            {order.pickupAreaName || "موقع محدد عبر GPS"}
          </p>
          <p className="mt-0.5 truncate text-xs text-gray-500">
            {order.pickupAddress || order.pickupGovernorateName}
          </p>
        </div>
      </div>

      <div className={`flex min-w-0 items-start gap-3 rounded-xl bg-orange-50 ${pointClass}`}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-orange-600 shadow-sm">
          <MapPin aria-hidden="true" className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold text-orange-800">منطقة التسليم</p>
          <p className={`mt-1 truncate font-extrabold text-gray-900 ${titleClass}`}>
            {order.dropoffAreaName || "موقع محدد عبر GPS"}
          </p>
          <p className="mt-0.5 truncate text-xs text-gray-500">
            {order.dropoffAddress || order.dropoffGovernorateName}
          </p>
        </div>
      </div>
    </div>
  );
}

function OrderTimeline({ activeStageIndex }: { activeStageIndex: number }) {
  const progress =
    activeStageIndex < 0
      ? 0
      : (activeStageIndex / (CUSTOMER_ORDER_STATUS_STEPS.length - 1)) * 100;

  return (
    <div className="px-1 pb-1 pt-3">
      <div className="relative">
        <div className="absolute left-[16.6667%] right-[16.6667%] top-4 h-1 rounded-full bg-gray-100">
          <motion.div
            className="absolute right-0 top-0 h-full rounded-full bg-teal-500"
            initial={false}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
        </div>
        <ol className="relative flex">
          {CUSTOMER_ORDER_STATUS_STEPS.map((step, index) => {
            const StepIcon = CUSTOMER_STEP_ICONS[index] ?? CheckCircle2;
            const isCurrent = index === activeStageIndex;
            const isComplete = index < activeStageIndex;

            return (
              <li key={step.code} className="flex min-w-0 flex-1 flex-col items-center text-center">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors ${
                    isCurrent
                      ? "border-teal-600 bg-teal-600 text-white shadow-md shadow-teal-600/20"
                      : isComplete
                        ? "border-teal-500 bg-teal-500 text-white"
                        : "border-gray-200 bg-white text-gray-400"
                  }`}
                >
                  <StepIcon aria-hidden="true" className="h-4 w-4" />
                </span>
                <span
                  className={`mt-2 max-w-20 text-[10px] leading-4 sm:max-w-none sm:text-xs ${
                    isCurrent || isComplete
                      ? "font-extrabold text-teal-800"
                      : "font-medium text-gray-400"
                  }`}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <main
          className="flex min-h-screen items-center justify-center bg-gray-50 p-6 text-teal-900"
          dir="rtl"
        >
          جارٍ تحميل متابعة الطلبات...
        </main>
      }
    >
      <TrackOrderContent />
    </Suspense>
  );
}

function TrackOrderContent() {
  const { status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [promoActive, setPromoActive] = useState(false);
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [expandedHistoryOrderNumber, setExpandedHistoryOrderNumber] = useState<string | null>(null);
  const [selectedStars, setSelectedStars] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingError, setRatingError] = useState("");
  const [ratingMessage, setRatingMessage] = useState("");
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [cancelMessage, setCancelMessage] = useState("");
  const [copyFeedback, setCopyFeedback] = useState<{
    orderId: string;
    message: string;
  } | null>(null);
  const loadingRef = useRef(false);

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

  const fetchOrders = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch("/api/orders", { cache: "no-store", signal });
    if (!response.ok) throw new Error(await readError(response, "تعذر تحميل طلباتك."));
    return parseOrderList(await response.json());
  }, []);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [router, status]);

  useEffect(() => {
    if (status !== "authenticated") return;

    const controller = new AbortController();
    let active = true;
    const loadOrders = async () => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      try {
        const nextOrders = await fetchOrders(controller.signal);
        if (active) {
          setOrders(nextOrders);
          setLoadError("");
        }
      } catch (error) {
        if (active && !(error instanceof Error && error.name === "AbortError")) {
          setLoadError(error instanceof Error ? error.message : "تعذر تحميل طلباتك.");
        }
      } finally {
        loadingRef.current = false;
        if (active) setIsLoading(false);
      }
    };

    void loadOrders();
    const interval = window.setInterval(() => {
      void loadOrders();
    }, 5000);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [fetchOrders, status]);

  const requestedOrderNumber = searchParams.get("orderNumber") ?? "";
  const historyOrders = orders.filter((order) =>
    !isActiveCustomerOrderStatus(order.status.code) &&
    order.status.code !== "awaiting_customer",
  );
  const activeOrders = orders.filter(
    (order) =>
      isActiveCustomerOrderStatus(order.status.code) ||
      order.status.code === "awaiting_customer",
  );
  const requestedActiveOrder = activeOrders.find(
    (order) => order.orderNumber === requestedOrderNumber,
  );
  const activeOrder = requestedActiveOrder ?? activeOrders[0] ?? null;
  const requestedHistoryOrder = historyOrders.find(
    (order) => order.orderNumber === requestedOrderNumber,
  );
  const expandedOrderNumber =
    expandedHistoryOrderNumber ?? requestedHistoryOrder?.orderNumber ?? null;
  const expandedHistoryOrder =
    historyOrders.find((order) => order.orderNumber === expandedOrderNumber) ?? null;
  const createdOrderNumber =
    searchParams.get("created") === "1" ? requestedOrderNumber : "";
  const showCreatedMessage =
    createdOrderNumber !== "" && activeOrder?.orderNumber === createdOrderNumber;
  const activeStageIndex = activeOrder
    ? getCustomerOrderStageIndex(activeOrder.status.code)
    : -1;
  const activeStatusLabel = activeOrder
    ? getCustomerOrderStatusLabel(activeOrder.status.code) ?? activeOrder.status.nameAr
    : "";
  const activeStatusMessage = activeOrder
    ? getCustomerStatusMessage(activeOrder.status.code)
    : null;

  async function copyActiveOrderNumber() {
    if (!activeOrder) return;

    try {
      await navigator.clipboard.writeText(
        formatCustomerOrderNumber(activeOrder.orderNumber),
      );
      setCopyFeedback({ orderId: activeOrder.id, message: "تم نسخ رقم الطلب" });
    } catch {
      setCopyFeedback({ orderId: activeOrder.id, message: "تعذر نسخ رقم الطلب" });
    }
  }

  function toggleHistoryOrder(orderNumber: string) {
    const isCurrentlyExpanded = expandedHistoryOrder?.orderNumber === orderNumber;
    setRatingError("");
    setRatingMessage("");
    setSelectedStars(0);
    setRatingComment("");

    if (isCurrentlyExpanded) {
      setExpandedHistoryOrderNumber(null);
      router.replace("/track-order", { scroll: false });
      return;
    }

    setExpandedHistoryOrderNumber(orderNumber);
    router.push(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`, {
      scroll: false,
    });
  }

  async function cancelActiveOrder() {
    setCancelError("");
    if (!activeOrder || activeOrder.status.code !== "waiting_assignment") {
      setCancelError("لا يمكن إلغاء الطلب بعد بدء تنفيذه.");
      return;
    }

    setIsCancellingOrder(true);
    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(activeOrder.id)}/cancel`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(await readError(response, "تعذر إلغاء الطلب."));
      }

      const result: unknown = await response.json().catch(() => null);
      if (!isRecord(result) || !isStatus(result.status)) {
        throw new Error("تعذر قراءة حالة الطلب بعد الإلغاء.");
      }

      const cancelledStatus = result.status;
      setOrders((currentOrders) =>
        currentOrders.map((order) =>
          order.id === activeOrder.id ? { ...order, status: cancelledStatus } : order,
        ),
      );
      setCancelMessage("تم إلغاء الطلب بنجاح.");
      setIsCancelDialogOpen(false);
      void fetchOrders()
        .then(setOrders)
        .catch((error) =>
          setLoadError(
            error instanceof Error ? error.message : "تعذر تحديث حالة الطلب.",
          ),
        );
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : "تعذر إلغاء الطلب.");
    } finally {
      setIsCancellingOrder(false);
    }
  }

  async function submitRating(event: FormEvent<HTMLFormElement>, order: TrackedOrder) {
    event.preventDefault();
    setRatingError("");
    setRatingMessage("");
    if (!canSubmitOrderRating(order.status.code, order.rating !== null)) {
      setRatingError("يمكنك تقييم الطلب بعد توصيله فقط.");
      return;
    }
    if (selectedStars < 1 || selectedStars > 5) {
      setRatingError("اختر تقييمًا من نجمة إلى خمس نجوم.");
      return;
    }

    setIsSubmittingRating(true);
    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(order.id)}/rating`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stars: selectedStars,
            comment: ratingComment.trim(),
          }),
        },
      );
      if (!response.ok) throw new Error(await readError(response, "تعذر حفظ التقييم."));

      setRatingMessage("شكرًا لك، تم حفظ تقييمك.");
      setRatingComment("");
      try {
        setOrders(await fetchOrders());
      } catch (error) {
        setLoadError(
          error instanceof Error ? error.message : "تعذر تحديث حالة التقييم.",
        );
      }
    } catch (error) {
      setRatingError(error instanceof Error ? error.message : "تعذر حفظ التقييم.");
    } finally {
      setIsSubmittingRating(false);
    }
  }

  if (status === "loading" || status === "unauthenticated") {
    return (
      <main
        className="flex min-h-screen items-center justify-center bg-gray-50 p-6 text-teal-900"
        dir="rtl"
      >
        جارٍ التحقق من تسجيل الدخول...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 text-gray-900 sm:px-6 sm:py-10" dir="rtl">
      <div className="mx-auto max-w-4xl">
        <motion.header
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-7 flex flex-wrap items-end justify-between gap-4"
        >
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800">
              <Clock3 aria-hidden="true" className="h-4 w-4" />
              متابعة لحظية
            </div>
            <h1 className="text-3xl font-black tracking-tight text-gray-950 sm:text-4xl">
              طلباتك
            </h1>
            <p className="mt-2 text-sm leading-6 text-gray-500">
              تابع طلبك النشط وراجع سجل طلباتك السابقة.
            </p>
          </div>
          {activeOrder &&
            activeOrder.status.code !== "awaiting_customer" && (
            <p className="max-w-xs rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-800">
              لديك طلب قيد التنفيذ، لا يمكنك إنشاء طلب جديد حتى يكتمل أو يتم إلغاؤه.
            </p>
          )}
        </motion.header>

        {promoActive && (
          <div className="mb-5 rounded-2xl border border-orange-200 bg-gradient-to-l from-orange-50 to-amber-50 p-4 text-center text-sm font-black text-orange-900">
            🎉 خصم 50% على أي طلب — العرض لمدة أسبوع فقط!
          </div>
        )}

        <AnimatePresence initial={false}>
          {showCreatedMessage && activeOrder && (
            <motion.div
              key="created-message"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              role="status"
              className="mb-5 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-emerald-800"
            >
              <p className="font-extrabold">
                تم استلام طلبك! مندوب الشحن هيتصل بيك خلال دقائق.
              </p>
              <p className="mt-1 text-sm">
                رقم الطلب:{" "}
                <strong dir="ltr">{formatCustomerOrderNumber(activeOrder.orderNumber)}</strong>
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {loadError && (
          <p
            role="alert"
            className="mb-5 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm font-semibold text-red-800"
          >
            {loadError}
          </p>
        )}
        {cancelMessage && (
          <p
            role="status"
            className="mb-5 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800"
          >
            {cancelMessage}
          </p>
        )}

        <section aria-labelledby="active-order-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="active-order-heading" className="text-lg font-black text-gray-900">
              الطلب النشط
            </h2>
          </div>

          {isLoading ? (
            <div className="animate-pulse rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <div className="h-5 w-36 rounded bg-gray-100" />
              <div className="mt-6 h-16 rounded-xl bg-gray-100" />
              <div className="mt-6 h-28 rounded-xl bg-gray-100" />
            </div>
          ) : activeOrder ? (
            <AnimatePresence mode="wait" initial={false}>
              <motion.article
                key={activeOrder.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm"
              >
                <div className="bg-gradient-to-l from-teal-900 to-teal-700 p-5 text-white sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold text-teal-100">رقم الطلب</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <h3 className="text-2xl font-black tracking-wide" dir="ltr">
                          {formatCustomerOrderNumber(activeOrder.orderNumber)}
                        </h3>
                        <button
                          type="button"
                          onClick={() => void copyActiveOrderNumber()}
                          className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-bold text-white transition hover:bg-white/20"
                        >
                          <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                          نسخ رقم الطلب
                        </button>
                      </div>
                      {copyFeedback?.orderId === activeOrder.id && (
                        <p role="status" aria-live="polite" className="mt-1 text-xs text-teal-100">
                          {copyFeedback.message}
                        </p>
                      )}
                      <p className="mt-2 text-xs text-teal-100">{formatDate(activeOrder.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <PackageCheck aria-hidden="true" className="h-6 w-6 text-teal-100" />
                      <span
                        className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${getStatusBadgeClass(
                          activeOrder.status.code,
                        )}`}
                      >
                        {activeStatusLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-6 p-4 sm:p-6">
                  <OrderTimeline activeStageIndex={activeStageIndex} />
                  <OrderRoute order={activeOrder} />

                  {activeStatusMessage && (
                    <p
                      role="status"
                      className="rounded-xl bg-teal-50 px-4 py-3 text-sm font-semibold leading-6 text-teal-800"
                    >
                      {activeStatusMessage}
                    </p>
                  )}

                  {activeOrder.status.code === "awaiting_customer" && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <p className="text-sm font-extrabold leading-6 text-amber-950">
                        المندوب حاول يتصل بك ولم ترد. يمكنك الاتصال به أو إنشاء طلب جديد.
                      </p>
                      {getDeliveryReasonText(activeOrder.deliveryReport) ? (
                        <p className="mt-2 text-sm font-semibold text-amber-900">
                          السبب: {getDeliveryReasonText(activeOrder.deliveryReport)}
                        </p>
                      ) : null}
                      <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        {activeOrder.deliveryReport?.courier?.phone ? (
                          <a
                            href={`tel:${activeOrder.deliveryReport.courier.phone.replace(/[^\d+]/g, "")}`}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-extrabold text-white"
                          >
                            <Phone aria-hidden="true" className="h-4 w-4" />
                            اتصل بالمندوب
                          </a>
                        ) : null}
                        <Link
                          href="/create-order"
                          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-orange-500 px-4 text-sm font-extrabold text-white"
                        >
                          إنشاء طلب جديد
                        </Link>
                      </div>
                    </div>
                  )}

                  {activeOrder.details && (
                    <div className="rounded-xl border border-gray-100 p-3">
                      <p className="text-xs font-bold text-gray-500">تفاصيل الطلب</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-gray-800">
                        {activeOrder.details}
                      </p>
                    </div>
                  )}

                  {activeOrder.status.code === "waiting_assignment" && (
                    <div className="flex justify-start border-t border-gray-100 pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          setCancelError("");
                          setCancelMessage("");
                          setIsCancelDialogOpen(true);
                        }}
                        disabled={isCancellingOrder}
                        className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <X aria-hidden="true" className="h-4 w-4" />
                        إلغاء الطلب
                      </button>
                    </div>
                  )}
                </div>
              </motion.article>
            </AnimatePresence>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-gray-100 bg-white px-5 py-9 text-center shadow-sm sm:py-11"
            >
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
                <PackageCheck aria-hidden="true" className="h-7 w-7" />
              </span>
              <h3 className="mt-4 text-lg font-extrabold text-gray-900">
                لا يوجد طلبات نشطة حالياً
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                أنشئ طلبًا جديدًا وسنعرض تحديثاته هنا.
              </p>
              <Link
                href="/create-order"
                className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-orange-500 px-5 text-sm font-extrabold text-white transition hover:bg-orange-600"
              >
                إنشاء طلب جديد
              </Link>
            </motion.div>
          )}
        </section>

        <section aria-labelledby="history-heading" className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 id="history-heading" className="text-lg font-black text-gray-900">
                سجل الطلبات
              </h2>
              <p className="mt-1 text-xs text-gray-500">طلبات مكتملة أو ملغاة</p>
            </div>
            {!isLoading && (
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-600">
                {historyOrders.length}
              </span>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
            {isLoading ? (
              <div className="animate-pulse space-y-3 p-4">
                <div className="h-16 rounded-xl bg-gray-100" />
                <div className="h-16 rounded-xl bg-gray-100" />
              </div>
            ) : historyOrders.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-gray-500">
                لا توجد طلبات سابقة في السجل.
              </p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {historyOrders.map((order) => {
                  const isExpanded = expandedHistoryOrder?.orderNumber === order.orderNumber;
                  const statusLabel =
                    getCustomerOrderStatusLabel(order.status.code) ?? order.status.nameAr;

                  return (
                    <motion.li
                      key={order.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="px-3 sm:px-4"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleHistoryOrder(order.orderNumber)}
                        className="flex min-h-[76px] w-full items-center gap-3 py-3 text-right"
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            order.status.code === "cancelled"
                              ? "bg-red-50 text-red-600"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          <PackageCheck aria-hidden="true" className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-gray-900" dir="ltr">
                              {formatCustomerOrderNumber(order.orderNumber)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(
                                order.status.code,
                              )}`}
                            >
                              {statusLabel}
                            </span>
                          </span>
                          <span className="mt-1 block text-xs text-gray-500">
                            {formatDate(order.createdAt)}
                          </span>
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            key={`${order.id}-details`}
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="space-y-3 pb-4">
                              {order.status.code === "delivered" && (
                                <OrderTimeline
                                  activeStageIndex={getCustomerOrderStageIndex(
                                    order.status.code,
                                  )}
                                />
                              )}
                              <OrderRoute order={order} compact />
                              {getDeliveryReasonText(order.deliveryReport) && (
                                <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">
                                  سبب عدم التوصيل: {getDeliveryReasonText(order.deliveryReport)}
                                </p>
                              )}
                              {order.details && (
                                <p className="rounded-xl bg-gray-50 p-3 text-sm leading-6 text-gray-700">
                                  {order.details}
                                </p>
                              )}

                              {order.rating ? (
                                <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3">
                                  <p className="text-xs font-bold text-emerald-800">تقييمك</p>
                                  <div className="mt-1 flex gap-1 text-amber-500" aria-label={`${order.rating.stars ?? 0} من 5 نجوم`}>
                                    {Array.from({ length: 5 }, (_, index) => (
                                      <Star
                                        key={index}
                                        aria-hidden="true"
                                        className={`h-4 w-4 ${
                                          index < (order.rating?.stars ?? 0)
                                            ? "fill-current"
                                            : "text-gray-300"
                                        }`}
                                      />
                                    ))}
                                  </div>
                                  {order.rating.comment && (
                                    <p className="mt-2 text-sm text-gray-700">
                                      {order.rating.comment}
                                    </p>
                                  )}
                                </div>
                              ) : order.status.code === "delivered" ? (
                                <form
                                  onSubmit={(event) => void submitRating(event, order)}
                                  className="rounded-xl border border-amber-100 bg-amber-50/70 p-3"
                                >
                                  <p className="text-sm font-extrabold text-gray-900">
                                    قيّم تجربتك
                                  </p>
                                  <div className="mt-2 flex gap-1" dir="ltr">
                                    {[1, 2, 3, 4, 5].map((stars) => (
                                      <button
                                        key={stars}
                                        type="button"
                                        aria-label={`${stars} من 5 نجوم`}
                                        aria-pressed={selectedStars === stars}
                                        onClick={() => setSelectedStars(stars)}
                                        className={`rounded p-1 transition ${
                                          selectedStars >= stars
                                            ? "text-amber-500"
                                            : "text-gray-300 hover:text-amber-400"
                                        }`}
                                      >
                                        <Star
                                          aria-hidden="true"
                                          className={`h-6 w-6 ${
                                            selectedStars >= stars ? "fill-current" : ""
                                          }`}
                                        />
                                      </button>
                                    ))}
                                  </div>
                                  <textarea
                                    value={ratingComment}
                                    onChange={(event) => setRatingComment(event.target.value)}
                                    maxLength={1000}
                                    rows={2}
                                    className="mt-2 w-full rounded-lg border border-gray-200 bg-white p-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                                    placeholder="شاركنا رأيك (اختياري)"
                                  />
                                  {ratingError && (
                                    <p role="alert" className="mt-2 text-xs font-bold text-red-600">
                                      {ratingError}
                                    </p>
                                  )}
                                  {ratingMessage && (
                                    <p role="status" className="mt-2 text-xs font-bold text-emerald-700">
                                      {ratingMessage}
                                    </p>
                                  )}
                                  <button
                                    type="submit"
                                    disabled={isSubmittingRating || selectedStars === 0}
                                    className="mt-3 min-h-10 rounded-lg bg-teal-600 px-4 text-sm font-bold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {isSubmittingRating ? "جارٍ الإرسال..." : "إرسال التقييم"}
                                  </button>
                                </form>
                              ) : null}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <AnimatePresence>
          {isCancelDialogOpen &&
            activeOrder &&
            activeOrder.status.code === "waiting_assignment" && (
            <motion.div
              key="cancel-dialog"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/50 p-4 backdrop-blur-sm"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !isCancellingOrder) {
                  setIsCancelDialogOpen(false);
                }
              }}
            >
              <motion.div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="cancel-order-title"
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
                dir="rtl"
              >
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <X aria-hidden="true" className="h-5 w-5" />
                </div>
                <h2
                  id="cancel-order-title"
                  className="mt-3 text-center text-lg font-extrabold text-gray-900"
                >
                  تأكيد إلغاء الطلب
                </h2>
                <p className="mt-2 text-center text-sm text-gray-600">
                  هل أنت متأكد؟
                </p>
                {cancelError && (
                  <p role="alert" className="mt-3 text-center text-sm font-bold text-red-600">
                    {cancelError}
                  </p>
                )}
                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setIsCancelDialogOpen(false)}
                    disabled={isCancellingOrder}
                    className="min-h-11 flex-1 rounded-xl bg-gray-100 text-sm font-bold text-gray-700 transition hover:bg-gray-200 disabled:opacity-60"
                  >
                    تراجع
                  </button>
                  <button
                    type="button"
                    onClick={() => void cancelActiveOrder()}
                    disabled={isCancellingOrder}
                    className="min-h-11 flex-1 rounded-xl bg-red-500 text-sm font-bold text-white transition hover:bg-red-600 disabled:opacity-60"
                  >
                    {isCancellingOrder ? "جارٍ الإلغاء..." : "تأكيد الإلغاء"}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}
