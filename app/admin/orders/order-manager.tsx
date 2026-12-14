"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  canAdvanceOrderStatus,
  CUSTOMER_ORDER_STATUS_STEPS,
  getCustomerOrderStageIndex,
  getCustomerOrderStatusLabel,
  getOrderStageIndex,
  ORDER_STATUS_STEPS,
} from "@/lib/order-workflow";
import {
  formatOrderForWhatsApp,
  getLocationMapUrl,
} from "@/lib/order-copy";

type Courier = { id: string; fullName: string; phone: string };
type Merchant = { id: string; name: string; phone: string | null };
type Status = { code: string; nameAr: string };
type OrderFilter = "all" | "new" | "ongoing" | "delivered" | "cancelled";
type OrderSourceFilter = "all" | "customers" | "merchants";
type HistoryEntry = {
  createdAt: string;
  note: string | null;
  status: Status;
  admin: { email: string } | null;
};
type OrderRating = {
  stars: number | null;
  comment: string | null;
  adminReply: string | null;
  repliedAt: string | null;
  admin: { email: string } | null;
};
type AdminOrder = {
  id: string;
  orderNumber: string;
  createdAt: string;
  details: string | null;
  pickupGovernorateName: string;
  pickupAreaName: string | null;
  pickupAddress: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  pickupSource: string;
  dropoffGovernorateName: string;
  dropoffAreaName: string | null;
  dropoffAddress: string | null;
  dropoffLat: number | null;
  dropoffLng: number | null;
  dropoffSource: string;
  merchantId: string | null;
  customerPhone: string | null;
  merchant: Merchant | null;
  customer: { fullName: string | null; email: string; phone: string | null };
  status: Status;
  rating: OrderRating | null;
  courierId: string | null;
  courier: Courier | null;
  history: HistoryEntry[];
};
type AdminOrderData = { orders: AdminOrder[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStatus(value: unknown): value is Status {
  return isRecord(value) && typeof value.code === "string" && typeof value.nameAr === "string";
}

function isCourier(value: unknown): value is Courier {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.fullName === "string" &&
    typeof value.phone === "string"
  );
}

function isMerchant(value: unknown): value is Merchant {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (value.phone === null || typeof value.phone === "string")
  );
}

function isOrderRating(value: unknown): value is OrderRating {
  if (!isRecord(value)) return false;
  const nullableString = (item: unknown) => item === null || typeof item === "string";
  return (
    (value.stars === null ||
      (typeof value.stars === "number" &&
        Number.isInteger(value.stars) &&
        value.stars >= 1 &&
        value.stars <= 5)) &&
    nullableString(value.comment) &&
    nullableString(value.adminReply) &&
    nullableString(value.repliedAt) &&
    (value.admin === null ||
      (isRecord(value.admin) && typeof value.admin.email === "string"))
  );
}

function LocationDetails({
  title,
  areaName,
  governorateName,
  address,
  latitude,
  longitude,
}: {
  title: string;
  areaName: string | null;
  governorateName: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}) {
  const mapUrl = getLocationMapUrl(latitude, longitude);

  return (
    <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-4">
      <h4 className="font-bold text-slate-900">{title}</h4>
      <p className="mt-2 text-sm font-semibold text-slate-800">
        {areaName
          ? `المنطقة: ${areaName}${governorateName ? `، ${governorateName}` : ""}`
          : governorateName
            ? `${mapUrl ? "الموقع محدد عبر GPS · " : ""}المحافظة: ${governorateName}`
          : mapUrl
            ? "الموقع محدد عبر GPS"
            : "المنطقة غير محددة"}
      </p>
      {mapUrl ? (
        <a
          href={mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex min-h-10 items-center font-bold text-teal-800 underline"
        >
          فتح موقع GPS على خرائط Google
        </a>
      ) : null}
      {address ? (
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
          العنوان: {address}
        </p>
      ) : null}
    </div>
  );
}

function RouteMapLink({
  pickupLat,
  pickupLng,
  dropoffLat,
  dropoffLng,
}: {
  pickupLat: number | null;
  pickupLng: number | null;
  dropoffLat: number | null;
  dropoffLng: number | null;
}) {
  const hasRouteCoordinates =
    pickupLat !== null &&
    pickupLng !== null &&
    dropoffLat !== null &&
    dropoffLng !== null &&
    Number.isFinite(pickupLat) &&
    Number.isFinite(pickupLng) &&
    Number.isFinite(dropoffLat) &&
    Number.isFinite(dropoffLng) &&
    pickupLat >= -90 &&
    pickupLat <= 90 &&
    dropoffLat >= -90 &&
    dropoffLat <= 90 &&
    pickupLng >= -180 &&
    pickupLng <= 180 &&
    dropoffLng >= -180 &&
    dropoffLng <= 180;
  if (!hasRouteCoordinates) return null;

  const origin = `${pickupLat},${pickupLng}`;
  const destination = `${dropoffLat},${dropoffLng}`;
  const routeUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=driving`;

  return (
    <a
      href={routeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-9 items-center rounded-lg bg-teal-50 px-3 text-xs font-bold text-teal-900 transition hover:bg-teal-100 sm:text-sm"
    >
      فتح مسار الاستلام والتسليم على خرائط Google
    </a>
  );
}

function isAdminOrder(value: unknown): value is AdminOrder {
  if (!isRecord(value)) return false;
  const nullableString = (item: unknown) => item === null || typeof item === "string";
  const nullableNumber = (item: unknown) =>
    item === null || (typeof item === "number" && Number.isFinite(item));
  const customerValid =
    isRecord(value.customer) &&
    nullableString(value.customer.fullName) &&
    typeof value.customer.email === "string" &&
    nullableString(value.customer.phone);
  const courierValid = value.courier === null || isCourier(value.courier);
  const merchantValid = value.merchant === null || isMerchant(value.merchant);
  const historyValid =
    Array.isArray(value.history) &&
    value.history.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.createdAt === "string" &&
        nullableString(entry.note) &&
        isStatus(entry.status) &&
        (entry.admin === null ||
          (isRecord(entry.admin) && typeof entry.admin.email === "string")),
    );

  return (
    typeof value.id === "string" &&
    typeof value.orderNumber === "string" &&
    typeof value.createdAt === "string" &&
    nullableString(value.details) &&
    typeof value.pickupGovernorateName === "string" &&
    nullableString(value.pickupAreaName) &&
    nullableString(value.pickupAddress) &&
    nullableNumber(value.pickupLat) &&
    nullableNumber(value.pickupLng) &&
    typeof value.pickupSource === "string" &&
    typeof value.dropoffGovernorateName === "string" &&
    nullableString(value.dropoffAreaName) &&
    nullableString(value.dropoffAddress) &&
    nullableNumber(value.dropoffLat) &&
    nullableNumber(value.dropoffLng) &&
    typeof value.dropoffSource === "string" &&
    nullableString(value.merchantId) &&
    nullableString(value.customerPhone) &&
    merchantValid &&
    customerValid &&
    isStatus(value.status) &&
    (value.rating === null || isOrderRating(value.rating)) &&
    nullableString(value.courierId) &&
    courierValid &&
    historyValid
  );
}

function parseAdminOrderData(value: unknown): AdminOrderData {
  if (
    !isRecord(value) ||
    !Array.isArray(value.orders) ||
    !value.orders.every(isAdminOrder)
  ) {
    throw new Error("استجابة إدارة الطلبات غير صالحة.");
  }
  return { orders: value.orders };
}

async function readError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  if (isRecord(body) && typeof body.error === "string") return body.error;
  return fallback;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value),
  );
}

function getOrderStatusClassName(statusCode: string) {
  if (statusCode === "delivered") return "bg-emerald-100 text-emerald-800";
  if (["cancelled", "rejected", "failed"].includes(statusCode)) {
    return "bg-red-100 text-red-800";
  }
  if (statusCode === "waiting_assignment") return "bg-amber-100 text-amber-900";
  if (statusCode === "assigned") return "bg-teal-100 text-teal-800";
  if (statusCode === "received") return "bg-sky-100 text-sky-800";
  return "bg-amber-100 text-amber-900";
}

function OrderTimeline({ order }: { order: AdminOrder }) {
  const currentStageIndex = getCustomerOrderStageIndex(order.status.code);
  const currentHistoryEntry = order.history.find(
    (entry) => entry.status.code === order.status.code,
  );

  return (
    <section className="mt-4 rounded-2xl border border-teal-100 bg-teal-50/50 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-extrabold text-teal-950">مراحل تنفيذ الطلب</h3>
        <span className="rounded-full bg-teal-100 px-3 py-1 text-sm font-bold text-teal-900">
          الحالة الحالية:{" "}
          {getCustomerOrderStatusLabel(order.status.code) ?? order.status.nameAr}
        </span>
      </div>

      {currentStageIndex < 0 ? (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {order.status.nameAr}
          {currentHistoryEntry ? ` · ${formatDate(currentHistoryEntry.createdAt)}` : ""}
        </p>
      ) : null}

      <ol className="mt-4 space-y-3">
        {CUSTOMER_ORDER_STATUS_STEPS.map((step, index) => {
          const stageHistory = order.history.filter(
            (entry) => getCustomerOrderStageIndex(entry.status.code) === index,
          );
          const historyEntry = stageHistory[stageHistory.length - 1];
          const isCurrent = currentStageIndex === index;

          return (
            <li key={step.code} className="flex gap-3">
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
                  isCurrent
                    ? "bg-teal-700 text-white ring-4 ring-teal-100"
                    : historyEntry
                      ? "bg-teal-500 text-white"
                      : "bg-slate-100 text-slate-500"
                }`}
              >
                {historyEntry ? "✓" : index + 1}
              </span>
              <div className="min-w-0 flex-1 border-b border-teal-100 pb-3 last:border-0">
                <p
                  className={`font-bold ${
                    isCurrent
                      ? "text-teal-950"
                      : historyEntry
                        ? "text-teal-800"
                        : "text-slate-500"
                  }`}
                >
                  {step.label}
                  {isCurrent ? <span className="mr-2 text-xs">(الحالة الحالية)</span> : null}
                </p>
                {historyEntry ? (
                  <p className="mt-1 text-xs text-slate-600">
                    {formatDate(historyEntry.createdAt)}
                    {historyEntry.admin ? ` · بواسطة ${historyEntry.admin.email}` : " · النظام"}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function AdminOrderManager() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [statusSelections, setStatusSelections] = useState<Record<string, string>>({});
  const [ratingReplyDrafts, setRatingReplyDrafts] = useState<Record<string, string>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<OrderSourceFilter>("all");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [busyRatingOrderId, setBusyRatingOrderId] = useState<string | null>(null);
  const [busyDeleteOrderId, setBusyDeleteOrderId] = useState<string | null>(null);
  const [pendingDeleteOrder, setPendingDeleteOrder] = useState<AdminOrder | null>(null);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [notificationWarningMessage, setNotificationWarningMessage] = useState("");
  const [copyFeedback, setCopyFeedback] = useState<
    Record<string, { status: "success" | "error"; message: string }>
  >({});
  const deletedOrderIds = useRef(new Set<string>());

  const fetchAdminData = useCallback(async (signal?: AbortSignal) => {
    const query = sourceFilter === "all" ? "" : `?source=${sourceFilter}`;
    const response = await fetch(`/api/admin/orders${query}`, {
      cache: "no-store",
      signal,
    });
    if (!response.ok) throw new Error(await readError(response, "تعذر تحميل الطلبات."));
    return parseAdminOrderData(await response.json());
  }, [sourceFilter]);

  const applyAdminData = useCallback((payload: AdminOrderData) => {
    setOrders(payload.orders.filter((order) => !deletedOrderIds.current.has(order.id)));
    setErrorMessage("");
  }, []);

  async function copyOrderData(order: AdminOrder) {
    if (!navigator.clipboard?.writeText) {
      setCopyFeedback((current) => ({
        ...current,
        [order.id]: {
          status: "error",
          message: "تعذر الوصول إلى الحافظة في هذا المتصفح.",
        },
      }));
      return;
    }

    try {
      await navigator.clipboard.writeText(formatOrderForWhatsApp(order));
      setCopyFeedback((current) => ({
        ...current,
        [order.id]: { status: "success", message: "تم نسخ بيانات الطلب." },
      }));
    } catch {
      setCopyFeedback((current) => ({
        ...current,
        [order.id]: {
          status: "error",
          message: "تعذر نسخ البيانات. تحقق من صلاحية الحافظة وحاول مرة أخرى.",
        },
      }));
    }
  }

  async function saveRatingReply(order: AdminOrder) {
    if (!order.rating) return;
    const adminReply = (ratingReplyDrafts[order.id] ?? order.rating.adminReply ?? "").trim();
    if (!adminReply) {
      setErrorMessage("اكتب ردًا قبل إرساله.");
      return;
    }

    setBusyRatingOrderId(order.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}/rating`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ adminReply }),
        },
      );
      if (!response.ok) throw new Error(await readError(response, "تعذر حفظ الرد."));
      const result: unknown = await response.json();
      if (
        !isRecord(result) ||
        typeof result.adminReply !== "string" ||
        typeof result.repliedAt !== "string" ||
        !isRecord(result.admin) ||
        typeof result.admin.email !== "string"
      ) {
        throw new Error("استجابة حفظ الرد غير صالحة.");
      }

      const updatedRating: OrderRating = {
        ...order.rating,
        adminReply: result.adminReply,
        repliedAt: result.repliedAt,
        admin: { email: result.admin.email },
      };
      setOrders((current) =>
        current.map((item) =>
          item.id === order.id ? { ...item, rating: updatedRating } : item,
        ),
      );
      setRatingReplyDrafts((current) => ({ ...current, [order.id]: adminReply }));
      setStatusMessage("تم إرسال رد الإدارة على تقييم الطلب.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر حفظ الرد.");
    } finally {
      setBusyRatingOrderId(null);
    }
  }

  useEffect(() => {
    let active = true;
    let requestPending = false;
    let controller: AbortController | null = null;
    const load = async () => {
      if (requestPending) return;
      requestPending = true;
      controller = new AbortController();
      try {
        const payload = await fetchAdminData(controller.signal);
        if (active) applyAdminData(payload);
      } catch (error) {
        if (active && !(error instanceof Error && error.name === "AbortError")) {
          setErrorMessage(error instanceof Error ? error.message : "تعذر تحميل الطلبات.");
        }
      } finally {
        requestPending = false;
        if (active) setIsLoading(false);
      }
    };

    void load();
    const interval = window.setInterval(() => {
      void load();
    }, 15000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(interval);
    };
  }, [applyAdminData, fetchAdminData]);

  async function advanceOrder(order: AdminOrder, statusCode: string) {
    const currentIndex = getOrderStageIndex(order.status.code);
    const nextStep = currentIndex >= 0 ? ORDER_STATUS_STEPS[currentIndex + 1] : undefined;
    if (!nextStep || statusCode !== nextStep.code) {
      setErrorMessage("اختر المرحلة التالية المتاحة للطلب.");
      return;
    }
    if (!canAdvanceOrderStatus(order.status.code, statusCode)) {
      setErrorMessage("لا يمكن تخطي مراحل سير الطلب أو الرجوع إلى مرحلة سابقة.");
      return;
    }

    setBusyOrderId(order.id);
    setErrorMessage("");
    setStatusMessage("");
    setNotificationWarningMessage("");
    try {
      const response = await fetch(`/api/admin/orders/${order.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          statusCode,
          note: notes[order.id]?.trim() || undefined,
        }),
      });
      if (!response.ok) throw new Error(await readError(response, "تعذر تحديث حالة الطلب."));
      const result: unknown = await response.json();
      const notificationWarning =
        isRecord(result) && typeof result.notificationWarning === "string"
          ? result.notificationWarning
          : "";
      setStatusMessage(`تم تحديث حالة الطلب ${order.orderNumber}.`);
      setNotificationWarningMessage(notificationWarning);
      setStatusSelections((current) => {
        const selections = { ...current };
        delete selections[order.id];
        return selections;
      });
      applyAdminData(await fetchAdminData());
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر تحديث حالة الطلب.");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function deleteOrder() {
    if (!pendingDeleteOrder) return;
    const order = pendingDeleteOrder;
    setBusyDeleteOrderId(order.id);
    setDeleteErrorMessage("");
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(await readError(response, "تعذر حذف الطلب."));
      }

      const result: unknown = await response.json();
      if (!isRecord(result) || typeof result.message !== "string") {
        throw new Error("استجابة حذف الطلب غير صالحة.");
      }

      deletedOrderIds.current.add(order.id);
      setOrders((current) => current.filter((item) => item.id !== order.id));
      setStatusSelections((current) => {
        const next = { ...current };
        delete next[order.id];
        return next;
      });
      setNotes((current) => {
        const next = { ...current };
        delete next[order.id];
        return next;
      });
      setRatingReplyDrafts((current) => {
        const next = { ...current };
        delete next[order.id];
        return next;
      });
      setStatusMessage(result.message);
      setPendingDeleteOrder(null);
    } catch (error) {
      setDeleteErrorMessage(error instanceof Error ? error.message : "تعذر حذف الطلب.");
    } finally {
      setBusyDeleteOrderId(null);
    }
  }

  useEffect(() => {
    if (!pendingDeleteOrder || busyDeleteOrderId !== null) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPendingDeleteOrder(null);
        setDeleteErrorMessage("");
      }
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [busyDeleteOrderId, pendingDeleteOrder]);

  const newOrders = orders.filter((order) =>
    ["received", "waiting_assignment"].includes(order.status.code),
  );
  const ratedOrdersCount = orders.filter((order) => order.rating !== null).length;
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase("ar-EG");
  const filteredOrders = orders.filter((order) => {
    const matchesSearch =
      normalizedSearch === "" ||
      [
        order.orderNumber,
        order.customer.fullName ?? "",
        order.customer.phone ?? "",
        order.customerPhone ?? "",
        order.merchant?.name ?? "",
        order.merchant?.phone ?? "",
      ]
        .join(" ")
        .toLocaleLowerCase("ar-EG")
        .includes(normalizedSearch);
    const matchesSource =
      sourceFilter === "all" ||
      (sourceFilter === "merchants" && order.merchantId !== null) ||
      (sourceFilter === "customers" && order.merchantId === null);
    const matchesFilter =
      statusFilter === "all" ||
      (statusFilter === "new" &&
        ["received", "waiting_assignment"].includes(order.status.code)) ||
      (statusFilter === "delivered" && order.status.code === "delivered") ||
      (statusFilter === "cancelled" && order.status.code === "cancelled") ||
      (statusFilter === "ongoing" &&
        !["received", "waiting_assignment", "delivered", "failed", "cancelled"].includes(
          order.status.code,
        ));
    return matchesSearch && matchesSource && matchesFilter;
  });

  function openOrder(orderId: string) {
    setExpandedOrderId(orderId);
    document.getElementById(`order-${orderId}`)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-teal-100">لوحة الإدارة</p>
              <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">إدارة الطلبات</h1>
            </div>
            <nav className="flex flex-wrap gap-2 text-sm font-bold">
              <Link href="/admin" className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 hover:bg-white/10">
                لوحة الإدارة
              </Link>
              <Link href="/admin/areas" className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 hover:bg-white/10">
                إحداثيات المناطق
              </Link>
              <Link href="/admin/fares" className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 hover:bg-white/10">
                أسعار المشاوير
              </Link>
              <Link href="/admin/feedback" className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 hover:bg-white/10">
                الشكاوى والمقترحات
              </Link>
            </nav>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm leading-7 text-teal-50">
              تابع حالة الطلبات وتقييم العملاء ورد عليهم من نفس الصفحة.
            </p>
            <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-sm font-bold text-white">
              تقييمات العملاء: {isLoading ? "..." : ratedOrdersCount}
            </span>
          </div>
        </header>

        {/* Messages */}
        {errorMessage ? (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {errorMessage}
          </p>
        ) : null}
        {statusMessage ? (
          <p role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            {statusMessage}
          </p>
        ) : null}
        {notificationWarningMessage ? (
          <p role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            {notificationWarningMessage}
          </p>
        ) : null}

        {/* New Orders Alert */}
        {!isLoading && newOrders.length > 0 ? (
          <section
            aria-label="إشعارات الطلبات الجديدة"
            className="mt-5 rounded-2xl border border-orange-200 bg-orange-50 p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-orange-950">طلبات جديدة تحتاج إلى مراجعة</h2>
              <span className="rounded-full bg-orange-200 px-3 py-1 text-sm font-bold text-orange-950">
                {newOrders.length}
              </span>
            </div>
            <p className="mt-1 text-sm leading-6 text-orange-900">
              تبقى الطلبات هنا حتى تتغير حالتها، وتظهر أيضًا عند فتح اللوحة إذا وصلت أثناء إغلاقها.
            </p>
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {newOrders.map((order) => (
                <li key={order.id}>
                  <button
                    type="button"
                    onClick={() => openOrder(order.id)}
                    className="w-full rounded-xl border border-orange-200 bg-white p-4 text-right transition hover:border-orange-400"
                  >
                    <span className="block text-xs font-bold text-slate-500" dir="ltr">
                      {order.orderNumber}
                    </span>
                    <span className="mt-1 block font-extrabold text-slate-900">
                      {order.merchant
                        ? `محل · ${order.merchant.name}`
                        : `عميل · ${order.customer.fullName || "اسم غير مسجل"}`}
                    </span>
                    <span className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${getOrderStatusClassName(order.status.code)}`}>
                        {getCustomerOrderStatusLabel(order.status.code) ?? order.status.nameAr}
                      </span>
                      <time className="text-xs text-slate-500" dateTime={order.createdAt}>
                        {formatDate(order.createdAt)}
                      </time>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Search & Filter */}
        {isLoading ? (
          <p className="mt-5 rounded-xl bg-white p-6 text-center text-slate-600">جارٍ تحميل الطلبات...</p>
        ) : (
          <section className="mt-5">
            <div
              className="sticky top-0 z-30 -mx-4 mb-4 bg-slate-50/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
            >
              <div
              role="group"
              aria-label="تصفية الطلبات حسب المصدر"
              className="flex gap-2 overflow-x-auto"
            >
              {[
                { value: "all", label: "الكل" },
                { value: "customers", label: "طلبات العملاء" },
                { value: "merchants", label: "طلبات المحلات" },
              ].map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={sourceFilter === tab.value}
                  onClick={() => {
                    if (sourceFilter !== tab.value) setIsLoading(true);
                    setExpandedOrderId(null);
                    setSourceFilter(tab.value as OrderSourceFilter);
                  }}
                  className={`min-h-9 shrink-0 rounded-full px-4 text-xs font-bold transition sm:text-sm ${
                    sourceFilter === tab.value
                      ? "bg-teal-700 text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:text-teal-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              </div>
            </div>
            <div className="mb-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-slate-800">
                البحث برقم الطلب أو اسم العميل أو المحل أو الهاتف
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
                  placeholder="اكتب رقم الطلب أو الاسم أو الهاتف"
                />
              </label>
              <label className="text-sm font-bold text-slate-800">
                تصفية الطلبات
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as OrderFilter)}
                  className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3"
                >
                  <option value="all">جميع الطلبات</option>
                  <option value="new">الطلبات الجديدة</option>
                  <option value="ongoing">الطلبات الجارية</option>
                  <option value="delivered">الطلبات المكتملة</option>
                  <option value="cancelled">الطلبات الملغاة</option>
                </select>
              </label>
            </div>
            {orders.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-600">
                لا توجد طلبات ضمن المصدر المحدد.
              </p>
            ) : filteredOrders.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-600">
                لا توجد طلبات تطابق البحث أو التصفية المحددة.
              </p>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => {
                  const stageIndex = getOrderStageIndex(order.status.code);
                  const nextStep = stageIndex >= 0 ? ORDER_STATUS_STEPS[stageIndex + 1] : undefined;
                  const nextCustomerStageIndex = nextStep
                    ? getCustomerOrderStageIndex(nextStep.code)
                    : -1;
                  const currentCustomerStageIndex = getCustomerOrderStageIndex(order.status.code);
                  const nextStepLabel = nextStep
                    ? getCustomerOrderStatusLabel(nextStep.code) ?? nextStep.label
                    : "";
                  const selectedStatusCode = statusSelections[order.id] ?? "";
                  const canAdvance = nextStep && selectedStatusCode
                    ? canAdvanceOrderStatus(
                        order.status.code,
                        selectedStatusCode,
                      )
                    : false;
                  const copyResult = copyFeedback[order.id];
                  const rating = order.rating;
                  const isExpanded = expandedOrderId === order.id;

                  return (
                    <article
                      id={`order-${order.id}`}
                      key={order.id}
                      className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={isExpanded ? `order-details-${order.id}` : undefined}
                        onClick={() =>
                          setExpandedOrderId((current) =>
                            current === order.id ? null : order.id,
                          )
                        }
                        className="w-full bg-white p-4 text-right transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-teal-100 sm:p-5"
                      >
                        <div className="flex min-w-0 items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h2 className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
                              <span>الطلب </span>
                              <span dir="ltr" className="break-all">{order.orderNumber}</span>
                            </h2>
                            <p className="mt-1 truncate text-sm font-semibold text-slate-600">
                              {order.merchant
                                ? `محل · ${order.merchant.name}`
                                : `عميل · ${order.customer.fullName || "اسم غير مسجل"}`}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-bold ${getOrderStatusClassName(order.status.code)}`}
                            >
                              {getCustomerOrderStatusLabel(order.status.code) ?? order.status.nameAr}
                            </span>
                            <ChevronDown
                              aria-hidden="true"
                              className={`h-5 w-5 text-slate-500 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                            />
                          </div>
                        </div>
                        <time
                          dateTime={order.createdAt}
                          className="mt-2 block text-xs text-slate-500"
                        >
                          {formatDate(order.createdAt)}
                        </time>
                      </button>

                      {isExpanded && (
                        <div
                          id={`order-details-${order.id}`}
                          className="border-t border-slate-200 p-4 sm:p-5"
                        >
                        <section className="rounded-2xl border border-teal-100 bg-white p-4">
                          <h3 className="border-b border-slate-100 pb-4 text-lg font-extrabold text-teal-950">
                            بيانات الطلب
                          </h3>
                          <div className="grid gap-3 pt-4 sm:grid-cols-2">
                            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                              <h4 className="text-xs font-bold text-slate-500">اسم العميل</h4>
                              <p className="mt-1 font-extrabold text-slate-900">
                                {order.customer.fullName || "اسم غير مسجل"}
                              </p>
                            </div>
                            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                              <h4 className="text-xs font-bold text-slate-500">رقم الهاتف</h4>
                              <p className="mt-1 font-extrabold text-slate-900" dir="ltr">
                                {order.customer.phone || "غير مسجل"}
                              </p>
                            </div>
                            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                              <h4 className="text-xs font-bold text-slate-500">المصدر</h4>
                              <p className="mt-1 font-extrabold text-slate-900">
                                {order.merchant
                                  ? `طلب محل · ${order.merchant.name}`
                                  : "عميل مباشر"}
                              </p>
                            </div>
                            {order.merchant && (
                              <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3 sm:col-span-2">
                                <h4 className="text-xs font-bold text-sky-800">
                                  بيانات المحل
                                </h4>
                                <div className="mt-2 grid gap-3 sm:grid-cols-3">
                                  <p className="text-sm text-slate-700">
                                    اسم المحل:{" "}
                                    <strong className="text-slate-900">
                                      {order.merchant.name}
                                    </strong>
                                  </p>
                                  <p className="text-sm text-slate-700">
                                    رقم المحل:{" "}
                                    <strong className="text-slate-900" dir="ltr">
                                      {order.merchant.phone || "غير مسجل"}
                                    </strong>
                                  </p>
                                  <p className="text-sm text-slate-700">
                                    رقم العميل الذي أدخله المحل:{" "}
                                    <strong className="text-slate-900" dir="ltr">
                                      {order.customerPhone || "غير مسجل"}
                                    </strong>
                                  </p>
                                </div>
                              </div>
                            )}
                            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 sm:col-span-2">
                              <h4 className="text-xs font-bold text-slate-500">تفاصيل الطلب</h4>
                              <p className="mt-1 text-sm leading-6 text-slate-800">
                                {order.details?.trim() || "لا توجد تفاصيل إضافية."}
                              </p>
                            </div>
                          </div>
                        </section>

                        <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                          <h3 className="mb-3 text-base font-extrabold text-slate-900">
                            مسار الطلب
                          </h3>
                          <div className="grid gap-3 md:grid-cols-2">
                            <LocationDetails
                              title="مكان الاستلام"
                              areaName={order.pickupAreaName}
                              governorateName={order.pickupGovernorateName}
                              address={order.pickupAddress}
                              latitude={order.pickupLat}
                              longitude={order.pickupLng}
                            />
                            <LocationDetails
                              title="مكان التسليم"
                              areaName={order.dropoffAreaName}
                              governorateName={order.dropoffGovernorateName}
                              address={order.dropoffAddress}
                              latitude={order.dropoffLat}
                              longitude={order.dropoffLng}
                            />
                          </div>
                        </section>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void copyOrderData(order)}
                            className="inline-flex min-h-9 items-center justify-center rounded-lg bg-teal-700 px-3 text-xs font-bold text-white transition hover:bg-teal-800 sm:text-sm"
                          >
                            {copyResult?.status === "success" ? "تم النسخ" : "نسخ للواتساب"}
                          </button>
                          <RouteMapLink
                            pickupLat={order.pickupLat}
                            pickupLng={order.pickupLng}
                            dropoffLat={order.dropoffLat}
                            dropoffLng={order.dropoffLng}
                          />
                          <button
                            type="button"
                            disabled={
                              busyDeleteOrderId !== null ||
                              busyOrderId !== null ||
                              busyRatingOrderId !== null
                            }
                            onClick={() => {
                              setDeleteErrorMessage("");
                              setPendingDeleteOrder(order);
                            }}
                            className="inline-flex min-h-9 items-center justify-center rounded-lg border border-red-200 bg-white px-3 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                          >
                            حذف الطلب
                          </button>
                        </div>
                        {copyResult && (
                          <p
                            role={copyResult.status === "error" ? "alert" : "status"}
                            className={`mt-2 text-sm font-semibold ${
                              copyResult.status === "error" ? "text-red-700" : "text-emerald-800"
                            }`}
                          >
                            {copyResult.message}
                          </p>
                        )}

                        {/* Rating Section */}
                        {rating && (
                          <section className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <h3 className="text-lg font-extrabold text-amber-950">⭐ تقييم العميل</h3>
                                <div className="mt-2 flex flex-wrap items-center gap-3">
                                  <span className="text-xl tracking-widest text-amber-500">
                                    {Array.from({ length: 5 }, (_, index) => (
                                      <span key={index}>
                                        {rating.stars !== null && index < rating.stars ? "★" : "☆"}
                                      </span>
                                    ))}
                                  </span>
                                  <span className="font-bold text-amber-950">
                                    {rating.stars === null ? "لم يحدد العميل عدد النجوم" : `${rating.stars} من 5`}
                                  </span>
                                </div>
                              </div>
                              {rating.repliedAt && (
                                <p className="text-xs text-slate-600">
                                  {rating.admin ? `ردّ ${rating.admin.email}` : "تم الرد"} · {formatDate(rating.repliedAt)}
                                </p>
                              )}
                            </div>

                            <p className="mt-3 whitespace-pre-wrap rounded-xl bg-white p-4 text-sm leading-7 text-slate-800">
                              {rating.comment?.trim() || "لم يضف العميل تعليقًا."}
                            </p>
                            {rating.adminReply && (
                              <div className="mt-3 rounded-xl border border-teal-100 bg-white p-4">
                                <h4 className="text-sm font-bold text-teal-900">رد الإدارة</h4>
                                <p className="mt-1 whitespace-pre-wrap text-sm leading-7 text-slate-700">{rating.adminReply}</p>
                              </div>
                            )}
                            <label className="mt-4 block text-sm font-bold text-slate-800">
                              كتابة رد الإدارة
                              <textarea
                                rows={3}
                                maxLength={2000}
                                value={ratingReplyDrafts[order.id] ?? rating.adminReply ?? ""}
                                onChange={(event) =>
                                  setRatingReplyDrafts((current) => ({
                                    ...current,
                                    [order.id]: event.target.value,
                                  }))
                                }
                                className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 font-normal leading-6 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
                                placeholder="اكتب ردًا على تقييم العميل"
                              />
                            </label>
                            <button
                              type="button"
                              disabled={
                                busyRatingOrderId !== null ||
                                !(ratingReplyDrafts[order.id] ?? rating.adminReply ?? "").trim()
                              }
                              onClick={() => void saveRatingReply(order)}
                              className="mt-3 min-h-11 rounded-xl bg-amber-600 px-5 font-bold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                            >
                              {busyRatingOrderId === order.id ? "جارٍ إرسال الرد..." : "إرسال الرد"}
                            </button>
                          </section>
                        )}

                        {/* Status & Timeline */}
                        <section className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-lg font-extrabold text-slate-900">📊 الحالة والجدول الزمني</h3>
                            <span className={`rounded-full px-3 py-1.5 text-sm font-bold ${getOrderStatusClassName(order.status.code)}`}>
                              {getCustomerOrderStatusLabel(order.status.code) ?? order.status.nameAr}
                            </span>
                          </div>
                          <div className="mt-4 grid gap-3 rounded-xl bg-white p-4 sm:grid-cols-2">
                            {order.courier && (
                              <p className="text-sm text-slate-700 sm:col-span-2">
                                المندوب المسجل: <strong>{order.courier.fullName}</strong> ·{" "}
                                <span dir="ltr">{order.courier.phone}</span>
                              </p>
                            )}
                            <p className="text-sm text-slate-700">
                              وقت إنشاء الطلب: <strong>{formatDate(order.createdAt)}</strong>
                            </p>
                          </div>
                          <OrderTimeline order={order} />

                          <details className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
                            <summary className="cursor-pointer text-sm font-bold text-slate-700">
                              سجل الحالات والملاحظات
                            </summary>
                            <ol className="mt-3 space-y-3">
                              {order.history.map((entry, index) => (
                                <li key={`${entry.status.code}-${entry.createdAt}-${index}`} className="text-sm">
                                  <p className="font-semibold text-slate-800">{entry.status.nameAr}</p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    {formatDate(entry.createdAt)}
                                    {entry.admin ? ` · بواسطة المشرف: ${entry.admin.email}` : " · النظام"}
                                  </p>
                                  {entry.note && <p className="mt-1 text-slate-600">{entry.note}</p>}
                                </li>
                              ))}
                            </ol>
                          </details>

                          {nextStep ? (
                            <div className="mt-4 grid gap-3 rounded-xl bg-white p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                              <label className="text-sm font-semibold text-slate-700">
                                الحالة التالية المتاحة
                                <select
                                  value={selectedStatusCode}
                                  onChange={(event) =>
                                    setStatusSelections((current) => ({
                                      ...current,
                                      [order.id]: event.target.value,
                                    }))
                                  }
                                  className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3"
                                >
                                  <option value="">اختر الحالة التالية</option>
                                  <option value={nextStep.code}>
                                    {nextStepLabel}
                                    {nextCustomerStageIndex === currentCustomerStageIndex
                                      ? " (استكمال المرحلة)"
                                      : ""}
                                  </option>
                                </select>
                              </label>
                              <label className="text-sm font-semibold text-slate-700">
                                ملاحظة للتاريخ (اختياري)
                                <input
                                  value={notes[order.id] ?? ""}
                                  onChange={(event) =>
                                    setNotes((current) => ({
                                      ...current,
                                      [order.id]: event.target.value,
                                    }))
                                  }
                                  maxLength={500}
                                  className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
                                  placeholder="أضف ملاحظة عن هذا التحديث"
                                />
                              </label>
                              <button
                                type="button"
                                disabled={busyOrderId !== null || !canAdvance}
                                onClick={() => void advanceOrder(order, selectedStatusCode)}
                                className="min-h-12 rounded-xl bg-teal-700 px-5 font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                              >
                                {busyOrderId === order.id ? "جارٍ التحديث..." : "تحديث الحالة"}
                              </button>
                            </div>
                          ) : (
                            <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
                              {order.status.code === "delivered"
                                ? "اكتمل توصيل هذا الطلب."
                                : "لا توجد مرحلة تالية متاحة لهذه الحالة."}
                            </p>
                          )}
                        </section>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {pendingDeleteOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-order-title"
            aria-describedby="delete-order-warning"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-xl font-bold text-red-700" aria-hidden="true">
              !
            </div>
            <h2 id="delete-order-title" className="mt-4 text-xl font-extrabold text-slate-900">
              حذف الطلب نهائيًا
            </h2>
            <p id="delete-order-warning" className="mt-3 leading-7 text-slate-700">
              هل أنت متأكد من حذف هذا الطلب نهائياً؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <p className="mt-2 text-sm font-bold text-slate-600">
              رقم الطلب: <span dir="ltr">{pendingDeleteOrder.orderNumber}</span>
            </p>
            {deleteErrorMessage ? (
              <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {deleteErrorMessage}
              </p>
            ) : null}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                autoFocus
                disabled={busyDeleteOrderId !== null}
                onClick={() => {
                  setPendingDeleteOrder(null);
                  setDeleteErrorMessage("");
                }}
                className="min-h-11 rounded-xl border border-slate-300 px-5 font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={busyDeleteOrderId !== null}
                onClick={() => void deleteOrder()}
                className="min-h-11 rounded-xl bg-red-700 px-5 font-bold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:bg-red-300"
              >
                {busyDeleteOrderId === pendingDeleteOrder.id
                  ? "جارٍ حذف الطلب..."
                  : "نعم، احذف الطلب"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}