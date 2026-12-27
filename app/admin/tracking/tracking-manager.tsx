"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Clock3, RefreshCw, Search, Truck, UserRound, X } from "lucide-react";

type LastEvent = {
  id: string;
  type: string;
  actor: string;
  actorId: string | null;
  note: string | null;
  createdAt: string;
};

type TrackingOrder = {
  id: string;
  orderNumber: string;
  customerName: string | null;
  courierName: string | null;
  statusCode: string;
  updatedAt: string;
  lastEvent: LastEvent | null;
};

type TrackingTimelineEvent = {
  source: "order_event";
  id: string;
  orderId: string;
  type: string;
  actor: string;
  actorId: string | null;
  note: string | null;
  createdAt: string;
};

type TrackingStatusHistory = {
  source: "status_history";
  id: string;
  orderId: string;
  statusId: number;
  changedByAdminId: string | null;
  note: string | null;
  status: { code: string; nameAr: string };
  admin: { email: string } | null;
  createdAt: string;
};

type TrackingEvent = TrackingTimelineEvent | TrackingStatusHistory;
type ActorType = "customer" | "courier" | "admin" | "system";

const statusLabels: Record<string, string> = {
  received: "تم استلام الطلب",
  waiting_assignment: "في انتظار مندوب",
  assigned: "تم إسناد مندوب",
  awaiting_customer: "في انتظار رد العميل",
  delivered: "تم التوصيل",
  failed: "تعذر التوصيل",
  disputed: "قيد مراجعة الاعتراض",
  escalated: "تم تصعيد الطلب",
  cancelled: "تم إلغاء الطلب",
  picking_up: "جاري الاستلام",
  picked_up: "تم الاستلام",
  in_transit: "في الطريق",
  delivering: "جاري التوصيل",
  reviewing: "قيد المراجعة",
  courier_assigned: "تم إسناد مندوب",
  waiting_courier: "في انتظار مندوب",
  rejected: "مرفوض",
};

const statusOptions = [
  ["received", "تم استلام الطلب"],
  ["waiting_assignment", "في انتظار مندوب"],
  ["assigned", "تم إسناد مندوب"],
  ["awaiting_customer", "في انتظار رد العميل"],
  ["delivered", "تم التوصيل"],
  ["failed", "تعذر التوصيل"],
  ["disputed", "قيد مراجعة الاعتراض"],
  ["escalated", "تم تصعيد الطلب"],
  ["cancelled", "تم إلغاء الطلب"],
  ["picking_up", "جاري الاستلام"],
  ["picked_up", "تم الاستلام"],
  ["in_transit", "في الطريق"],
  ["delivering", "جاري التوصيل"],
  ["reviewing", "قيد المراجعة"],
  ["courier_assigned", "تم إسناد مندوب"],
  ["waiting_courier", "في انتظار مندوب"],
  ["rejected", "مرفوض"],
] as const;

const eventLabels: Record<string, string> = {
  WAITING_ASSIGNMENT: "بدأ انتظار المندوب",
  ASSIGNED: "تم إسناد الطلب إلى مندوب",
  CANCELLED: "تم إلغاء الطلب",
  DELIVERED: "تم تسجيل التوصيل",
  NOT_DELIVERED: "تعذر إتمام التوصيل",
  FAILED: "تعذر إتمام الطلب",
  DISPUTED: "تم تسجيل اعتراض",
  ESCALATED: "تم تصعيد الطلب",
  STATUS_CHANGED: "تم تحديث حالة الطلب",
};

const actorLabels: Record<string, string> = {
  SYSTEM: "النظام",
  CUSTOMER: "العميل",
  COURIER: "المندوب",
  ADMIN: "الإدارة",
};

const actorStyles: Record<ActorType, { card: string; badge: string; marker: string; dot: string }> = {
  customer: {
    card: "border-blue-200 bg-blue-50/60",
    badge: "bg-blue-100 text-blue-900",
    marker: "border-blue-500 bg-blue-50",
    dot: "bg-blue-600",
  },
  courier: {
    card: "border-emerald-200 bg-emerald-50/60",
    badge: "bg-emerald-100 text-emerald-900",
    marker: "border-emerald-500 bg-emerald-50",
    dot: "bg-emerald-600",
  },
  admin: {
    card: "border-violet-200 bg-violet-50/60",
    badge: "bg-violet-100 text-violet-900",
    marker: "border-violet-500 bg-violet-50",
    dot: "bg-violet-600",
  },
  system: {
    card: "border-slate-200 bg-slate-50",
    badge: "bg-slate-200 text-slate-800",
    marker: "border-slate-400 bg-slate-100",
    dot: "bg-slate-500",
  },
};

const dateFormatter = new Intl.DateTimeFormat("ar-EG", {
  dateStyle: "medium",
  timeStyle: "short",
});
const relativeNumberFormatter = new Intl.NumberFormat("en-US");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function parseLastEvent(value: unknown): LastEvent | null {
  if (value === null) return null;
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.type !== "string" ||
    typeof value.actor !== "string" ||
    !isNullableString(value.actorId) ||
    !isNullableString(value.note) ||
    typeof value.createdAt !== "string"
  ) {
    throw new Error("تعذر قراءة آخر حدث للطلب.");
  }
  return {
    id: value.id,
    type: value.type,
    actor: value.actor,
    actorId: value.actorId,
    note: value.note,
    createdAt: value.createdAt,
  };
}

function parseTrackingOrder(value: unknown): TrackingOrder {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.orderNumber !== "string" ||
    !isNullableString(value.customerName) ||
    !isNullableString(value.courierName) ||
    typeof value.statusCode !== "string" ||
    typeof value.updatedAt !== "string"
  ) {
    throw new Error("استجابة تتبع الطلبات غير صالحة.");
  }
  return {
    id: value.id,
    orderNumber: value.orderNumber,
    customerName: value.customerName,
    courierName: value.courierName,
    statusCode: value.statusCode,
    updatedAt: value.updatedAt,
    lastEvent: parseLastEvent(value.lastEvent),
  };
}

function parseTrackingOrders(payload: unknown): TrackingOrder[] {
  if (!isRecord(payload) || !Array.isArray(payload.orders)) {
    throw new Error("استجابة قائمة الطلبات غير صالحة.");
  }
  return payload.orders.map(parseTrackingOrder);
}

function parseTrackingEvent(value: unknown): TrackingEvent {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.orderId !== "string" ||
    typeof value.createdAt !== "string"
  ) {
    throw new Error("تعذر قراءة سجل أحداث الطلب.");
  }

  if (value.source === "order_event") {
    if (
      typeof value.type !== "string" ||
      typeof value.actor !== "string" ||
      !isNullableString(value.actorId) ||
      !isNullableString(value.note)
    ) {
      throw new Error("بيانات حدث الطلب غير صالحة.");
    }
    return {
      source: "order_event",
      id: value.id,
      orderId: value.orderId,
      type: value.type,
      actor: value.actor,
      actorId: value.actorId,
      note: value.note,
      createdAt: value.createdAt,
    };
  }

  const status = value.status;
  const admin = value.admin;
  const adminEmail =
    admin === null
      ? null
      : isRecord(admin) && typeof admin.email === "string"
        ? admin.email
        : undefined;
  if (
    value.source === "status_history" &&
    typeof value.statusId === "number" &&
    isNullableString(value.changedByAdminId) &&
    isNullableString(value.note) &&
    isRecord(status) &&
    typeof status.code === "string" &&
    typeof status.nameAr === "string" &&
    adminEmail !== undefined
  ) {
    return {
      source: "status_history",
      id: value.id,
      orderId: value.orderId,
      statusId: value.statusId,
      changedByAdminId: value.changedByAdminId,
      note: value.note,
      status: { code: status.code, nameAr: status.nameAr },
      admin: adminEmail === null ? null : { email: adminEmail },
      createdAt: value.createdAt,
    };
  }

  throw new Error("نوع سجل الطلب غير معروف.");
}

function parseTrackingTimeline(payload: unknown): {
  order: TrackingOrder;
  events: TrackingEvent[];
} {
  if (!isRecord(payload) || !Array.isArray(payload.orders) || !Array.isArray(payload.events)) {
    throw new Error("استجابة الخط الزمني غير صالحة.");
  }
  const order = payload.orders[0];
  if (!order) throw new Error("الطلب المحدد غير موجود.");
  return {
    order: parseTrackingOrder(order),
    events: payload.events.map(parseTrackingEvent),
  };
}

async function readResponse(response: Response): Promise<unknown> {
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.error === "string"
        ? payload.error
        : "تعذر تحميل بيانات تتبع الطلبات.";
    throw new Error(message);
  }
  return payload;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

function formatRelativeTime(value: string) {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return "—";
  const deltaSeconds = Math.round((Date.now() - timestamp) / 1000);
  if (Math.abs(deltaSeconds) < 45) {
    return deltaSeconds < 0 ? "بعد لحظات" : "منذ لحظات";
  }

  const formatUnit = (count: number, singular: string, dual: string, plural: string, general: string) => {
    const number = relativeNumberFormatter.format(count);
    if (count === 1) return singular;
    if (count === 2) return dual;
    if (count <= 10) return `${number} ${plural}`;
    return `${number} ${general}`;
  };

  const seconds = Math.abs(deltaSeconds);
  const phrase =
    seconds < 3_600
      ? formatUnit(Math.max(1, Math.floor(seconds / 60)), "دقيقة واحدة", "دقيقتين", "دقائق", "دقيقة")
      : seconds < 86_400
        ? formatUnit(Math.floor(seconds / 3_600), "ساعة واحدة", "ساعتين", "ساعات", "ساعة")
        : formatUnit(Math.floor(seconds / 86_400), "يوم واحد", "يومين", "أيام", "يوم");
  return deltaSeconds < 0 ? `بعد ${phrase}` : `منذ ${phrase}`;
}

function statusLabel(statusCode: string) {
  return statusLabels[statusCode] ?? statusCode;
}

function statusClassName(statusCode: string) {
  if (statusCode === "waiting_assignment" || statusCode === "waiting_courier" || statusCode === "received") {
    return "bg-slate-100 text-slate-700";
  }
  if (statusCode === "delivered") return "bg-green-100 text-green-800";
  if (["cancelled", "rejected", "failed"].includes(statusCode)) {
    return "bg-red-100 text-red-800";
  }
  if (["awaiting_customer", "disputed", "escalated"].includes(statusCode)) {
    return "bg-amber-100 text-amber-900";
  }
  if (["assigned", "courier_assigned", "picking_up", "picked_up"].includes(statusCode)) {
    return "bg-blue-100 text-blue-800";
  }
  return "bg-teal-100 text-teal-900";
}

function eventLabel(event: TrackingEvent) {
  return event.source === "status_history"
    ? event.status.nameAr
    : eventLabels[event.type] ?? event.type;
}

function eventTypeTag(event: TrackingEvent) {
  return event.source === "status_history" ? event.status.code : event.type;
}

function eventActor(event: TrackingEvent) {
  if (event.source === "status_history") {
    return event.admin?.email ?? (event.changedByAdminId ? "الإدارة" : "النظام");
  }
  return actorLabels[event.actor] ?? event.actor;
}

function eventActorType(event: TrackingEvent): ActorType {
  if (event.source === "status_history") {
    return event.admin || event.changedByAdminId ? "admin" : "system";
  }
  switch (event.actor) {
    case "CUSTOMER":
      return "customer";
    case "COURIER":
      return "courier";
    case "ADMIN":
      return "admin";
    default:
      return "system";
  }
}

function eventKey(event: TrackingEvent) {
  return `${event.source}:${event.id}`;
}

function TrackingSkeleton() {
  return (
    <div className="space-y-3" aria-label="جارٍ تحميل الطلبات">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="animate-pulse rounded-xl border border-slate-200 p-4">
          <div className="flex justify-between gap-3">
            <div className="h-4 w-28 rounded bg-slate-200" />
            <div className="h-6 w-20 rounded-full bg-slate-100" />
          </div>
          <div className="mt-4 h-3 w-2/3 rounded bg-slate-100" />
          <div className="mt-3 h-3 w-1/2 rounded bg-slate-100" />
          <div className="mt-4 h-3 w-full rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

function TimelineSkeleton() {
  return (
    <div className="space-y-4" aria-label="جارٍ تحميل الخط الزمني">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex gap-3">
          <div className="mt-1 h-4 w-4 shrink-0 animate-pulse rounded-full bg-slate-200" />
          <div className="w-full animate-pulse rounded-xl border border-slate-100 p-4">
            <div className="h-3 w-1/3 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-2/3 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TrackingManager() {
  const [orders, setOrders] = useState<TrackingOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<TrackingOrder | null>(null);
  const [timeline, setTimeline] = useState<TrackingEvent[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isTimelineLoading, setIsTimelineLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [newTimelineIds, setNewTimelineIds] = useState<string[]>([]);
  const [refreshCounter, setRefreshCounter] = useState(0);
  const selectedOrderRef = useRef<TrackingOrder | null>(null);
  const timelineOrderIdRef = useRef<string | null>(null);
  const seenTimelineIdsRef = useRef<Set<string>>(new Set());
  const terminalTimelineLoadedOrderIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let requestPending = false;
    let controller: AbortController | null = null;

    const load = async () => {
      if (requestPending) return;
      requestPending = true;
      controller = new AbortController();
      try {
        const response = await fetch("/api/admin/tracking", {
          cache: "no-store",
          signal: controller.signal,
        });
        const nextOrders = parseTrackingOrders(await readResponse(response));
        if (!active) return;
        setOrders(nextOrders);

        const selectedFromList = nextOrders.find((order) => order.id === selectedOrderId);
        const selectedSummary = selectedFromList ?? selectedOrderRef.current;
        if (selectedFromList) {
          selectedOrderRef.current = selectedFromList;
          setSelectedOrder(selectedFromList);
        }

        const selectedIsTerminal =
          selectedSummary !== null &&
          ["delivered", "cancelled", "failed"].includes(selectedSummary.statusCode);
        if (!selectedIsTerminal && terminalTimelineLoadedOrderIdRef.current === selectedOrderId) {
          terminalTimelineLoadedOrderIdRef.current = null;
        }
        const shouldFetchTimeline =
          selectedOrderId !== null &&
          (!selectedIsTerminal ||
            terminalTimelineLoadedOrderIdRef.current !== selectedOrderId);

        if (shouldFetchTimeline && selectedOrderId) {
          const timelineResponse = await fetch(
            `/api/admin/tracking?orderId=${encodeURIComponent(selectedOrderId)}`,
            { cache: "no-store", signal: controller.signal },
          );
          const detail = parseTrackingTimeline(await readResponse(timelineResponse));
          if (!active) return;

          selectedOrderRef.current = detail.order;
          setSelectedOrder(detail.order);
          setTimeline(detail.events);

          const currentIds = new Set(detail.events.map(eventKey));
          if (timelineOrderIdRef.current !== selectedOrderId) {
            timelineOrderIdRef.current = selectedOrderId;
            seenTimelineIdsRef.current = currentIds;
            setNewTimelineIds([]);
          } else {
            const arrivedIds = [...currentIds].filter(
              (id) => !seenTimelineIdsRef.current.has(id),
            );
            seenTimelineIdsRef.current = currentIds;
            setNewTimelineIds(arrivedIds);
          }

          if (["delivered", "cancelled", "failed"].includes(detail.order.statusCode)) {
            terminalTimelineLoadedOrderIdRef.current = selectedOrderId;
          }
        }

        if (active) setErrorMessage("");
      } catch (error) {
        if (active && !(error instanceof Error && error.name === "AbortError")) {
          setErrorMessage(
            error instanceof Error ? error.message : "تعذر تحميل بيانات التتبع.",
          );
        }
      } finally {
        requestPending = false;
        if (active) {
          setIsLoading(false);
          setIsRefreshing(false);
          setIsTimelineLoading(false);
        }
      }
    };

    void load();
    const intervalId = window.setInterval(() => void load(), 25_000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(intervalId);
    };
  }, [selectedOrderId, refreshCounter]);

  const filteredOrders = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return orders.filter((order) => {
      const matchesStatus = !statusFilter || order.statusCode === statusFilter;
      const matchesOrderNumber =
        !normalizedSearch ||
        order.orderNumber.toLocaleLowerCase().includes(normalizedSearch);
      return matchesStatus && matchesOrderNumber;
    });
  }, [orders, search, statusFilter]);

  const visibleStatuses = useMemo(() => {
    const statusCodes = new Set<string>(statusOptions.map(([code]) => code));
    for (const order of orders) statusCodes.add(order.statusCode);
    return [...statusCodes].map((code) => ({
      code,
      label: statusLabels[code] ?? code,
    }));
  }, [orders]);

  function selectOrder(order: TrackingOrder) {
    if (selectedOrderId === order.id) return;
    selectedOrderRef.current = order;
    timelineOrderIdRef.current = null;
    seenTimelineIdsRef.current = new Set();
    terminalTimelineLoadedOrderIdRef.current = null;
    setNewTimelineIds([]);
    setSelectedOrderId(order.id);
    setSelectedOrder(order);
    setTimeline([]);
    setIsTimelineLoading(true);
    setErrorMessage("");
  }

  function closeTimeline() {
    selectedOrderRef.current = null;
    timelineOrderIdRef.current = null;
    seenTimelineIdsRef.current = new Set();
    terminalTimelineLoadedOrderIdRef.current = null;
    setNewTimelineIds([]);
    setSelectedOrderId(null);
    setSelectedOrder(null);
    setTimeline([]);
    setIsTimelineLoading(false);
  }

  function refreshOrders() {
    setIsRefreshing(true);
    setRefreshCounter((current) => current + 1);
  }

  const sortedTimeline = [...timeline].sort(
    (left, right) =>
      new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
  );

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-teal-800">في السكة · لوحة الإدارة</p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-950">تتبع الطلبات</h1>
          </div>
          <Link
            href="/admin"
            className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:border-teal-300 hover:text-teal-900"
          >
            لوحة الإدارة
          </Link>
        </header>

        <section className="mt-5 grid min-w-0 grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_220px_auto_auto]">
          <label className="relative block min-w-0">
            <Search
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث برقم الطلب"
              aria-label="ابحث برقم الطلب"
              className="min-h-11 w-full rounded-lg border border-slate-200 bg-white py-2 pe-9 ps-3 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            />
          </label>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="تصفية حسب حالة الطلب"
            className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          >
            <option value="">كل الحالات</option>
            {visibleStatuses.map(({ code, label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={refreshOrders}
            disabled={isRefreshing}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 text-sm font-bold text-white transition hover:bg-teal-900 disabled:cursor-wait disabled:opacity-70 xl:w-auto"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            تحديث الآن
          </button>

          <div className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-50 px-3 text-xs font-semibold text-slate-600 sm:col-span-2 xl:col-span-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            تحديث تلقائي كل 25 ثانية
          </div>
        </section>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(320px,0.82fr)_minmax(0,1.18fr)]">
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold text-slate-900">الطلبات</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                {filteredOrders.length}
              </span>
            </div>

            {isLoading ? (
              <TrackingSkeleton />
            ) : filteredOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-12 text-center">
                <p className="font-bold text-slate-700">لا توجد طلبات</p>
                {orders.length > 0 ? (
                  <p className="mt-1 text-sm text-slate-500">
                    جرّب تغيير البحث أو الحالة المحددة.
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="max-h-[40dvh] space-y-3 overflow-y-auto overscroll-y-contain pe-1 sm:max-h-[55dvh] xl:max-h-[72vh]">
                {filteredOrders.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => selectOrder(order)}
                    aria-pressed={selectedOrderId === order.id}
                    className={`block w-full rounded-xl border p-4 text-right transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                      selectedOrderId === order.id
                        ? "border-teal-500 bg-teal-50/70 shadow-sm"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-teal-950">{order.orderNumber}</span>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${statusClassName(order.statusCode)}`}
                      >
                        {statusLabel(order.statusCode)}
                      </span>
                    </div>

                    <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <UserRound className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        <span className="truncate">{order.customerName || "عميل غير مسجل"}</span>
                      </span>
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <Truck className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        <span className="truncate">{order.courierName || "غير معين"}</span>
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-3 border-t border-slate-100 pt-3">
                      <time
                        className="shrink-0 whitespace-nowrap text-xs text-slate-500"
                        dateTime={order.lastEvent?.createdAt ?? order.updatedAt}
                        title={formatDate(order.lastEvent?.createdAt ?? order.updatedAt)}
                      >
                        {formatRelativeTime(order.lastEvent?.createdAt ?? order.updatedAt)}
                      </time>
                      <p className="min-w-0 flex-1 truncate text-sm leading-6 text-slate-700">
                        {order.lastEvent?.note ||
                          (order.lastEvent
                            ? eventLabels[order.lastEvent.type] ?? order.lastEvent.type
                            : "لا توجد أحداث مسجلة")}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="min-h-72 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            {selectedOrder ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-xs font-bold text-teal-800">الخط الزمني</p>
                    <h2 className="mt-1 text-xl font-extrabold text-slate-950">
                      {selectedOrder.orderNumber}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {selectedOrder.customerName || "عميل غير مسجل"}
                      {" · "}
                      {selectedOrder.courierName || "غير معين"}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      الأقدم أولًا · الأحدث في الأسفل
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex rounded-full px-3 py-1.5 text-xs font-bold ${statusClassName(selectedOrder.statusCode)}`}
                    >
                      {statusLabel(selectedOrder.statusCode)}
                    </span>
                    <button
                      type="button"
                      onClick={closeTimeline}
                      aria-label="إلغاء اختيار الطلب"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="mt-5 max-h-[60dvh] touch-pan-y overflow-y-auto overscroll-y-contain pe-1 sm:max-h-[65dvh] xl:max-h-[calc(100vh-18rem)]">
                  {isTimelineLoading ? (
                    <TimelineSkeleton />
                  ) : sortedTimeline.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">
                      لا توجد أحداث مسجلة لهذا الطلب.
                    </p>
                  ) : (
                    <ol className="space-y-0">
                      {sortedTimeline.map((event, index) => {
                        const actorStyle = actorStyles[eventActorType(event)];
                        const isNew = newTimelineIds.includes(eventKey(event));
                        return (
                          <li
                            key={eventKey(event)}
                            className="relative flex gap-3 pb-5 last:pb-0"
                          >
                            {index < sortedTimeline.length - 1 ? (
                              <span
                                aria-hidden="true"
                                className="absolute right-[9px] top-5 h-[calc(100%-12px)] w-px bg-slate-200"
                              />
                            ) : null}
                            <span
                              className={`relative mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${actorStyle.marker}`}
                              aria-hidden="true"
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${actorStyle.dot}`} />
                            </span>
                            <div className={`min-w-0 flex-1 rounded-xl border p-4 ${actorStyle.card}`}>
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="font-bold text-slate-900">{eventLabel(event)}</p>
                                  <span
                                    className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${actorStyle.badge}`}
                                  >
                                    {eventActor(event)}
                                  </span>
                                </div>
                                <div className="text-left text-[11px] leading-5 text-slate-600">
                                  <time
                                    className="inline-flex items-center gap-1 font-semibold"
                                    dateTime={event.createdAt}
                                    title={formatDate(event.createdAt)}
                                    aria-label={`${formatRelativeTime(event.createdAt)} · ${formatDate(event.createdAt)}`}
                                  >
                                    <Clock3 className="h-3 w-3" aria-hidden="true" />
                                    {formatRelativeTime(event.createdAt)}
                                  </time>
                                </div>
                              </div>
                              <div className="mt-3 flex flex-wrap items-start gap-2">
                                {event.note ? (
                                  <p className="min-w-0 flex-1 whitespace-pre-wrap break-words rounded-lg bg-white/70 p-3 text-sm leading-6 text-slate-700">
                                    {event.note}
                                  </p>
                                ) : null}
                                <code
                                  dir="ltr"
                                  className="rounded-md bg-white/70 px-2 py-1 font-mono text-[10px] text-slate-500"
                                >
                                  {eventTypeTag(event)}
                                </code>
                              </div>
                              {isNew ? (
                                <span className="mt-3 inline-flex rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-900">
                                  جديد
                                </span>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              </>
            ) : (
              <div className="flex min-h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
                <p className="text-sm font-semibold text-slate-500">
                  {isLoading ? "جارٍ تحميل الطلبات..." : "اختر طلبًا لعرض الخط الزمني"}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
