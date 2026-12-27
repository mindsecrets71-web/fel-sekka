"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  Clock3,
  RefreshCw,
  Search,
  Truck,
  UserRound,
  X,
} from "lucide-react";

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

function statusLabel(statusCode: string) {
  return statusLabels[statusCode] ?? statusCode;
}

function statusClassName(statusCode: string) {
  if (statusCode === "delivered") return "bg-emerald-100 text-emerald-800";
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

function eventActor(event: TrackingEvent) {
  if (event.source === "status_history") {
    return event.admin?.email ?? (event.changedByAdminId ? "الإدارة" : "النظام");
  }
  return actorLabels[event.actor] ?? event.actor;
}

function eventActorType(event: TrackingEvent) {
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

function eventActorClassName(event: TrackingEvent) {
  switch (eventActorType(event)) {
    case "customer":
      return "border-amber-200 bg-amber-50/70 text-amber-950";
    case "courier":
      return "border-blue-200 bg-blue-50/70 text-blue-950";
    case "admin":
      return "border-violet-200 bg-violet-50/70 text-violet-950";
    default:
      return "border-slate-200 bg-slate-50 text-slate-800";
  }
}

function eventActorBadgeClassName(event: TrackingEvent) {
  switch (eventActorType(event)) {
    case "customer":
      return "bg-amber-100 text-amber-900";
    case "courier":
      return "bg-blue-100 text-blue-900";
    case "admin":
      return "bg-violet-100 text-violet-900";
    default:
      return "bg-slate-200 text-slate-800";
  }
}

function eventKey(event: TrackingEvent) {
  return `${event.source}:${event.id}`;
}

function formatRelativeTime(value: string) {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return "—";

  const deltaSeconds = Math.round((Date.now() - timestamp) / 1000);
  if (Math.abs(deltaSeconds) < 45) {
    return deltaSeconds < 0 ? "بعد لحظات" : "منذ لحظات";
  }

  const formatUnit = (
    count: number,
    singular: string,
    dual: string,
    plural: string,
    general: string,
  ) => {
    const number = relativeNumberFormatter.format(count);
    if (count === 1) return `${singular}`;
    if (count === 2) return dual;
    if (count >= 3 && count <= 10) return `${number} ${plural}`;
    return `${number} ${general}`;
  };

  const absoluteSeconds = Math.abs(deltaSeconds);
  let phrase: string;
  if (absoluteSeconds < 60 * 60) {
    const minutes = Math.max(1, Math.floor(absoluteSeconds / 60));
    phrase = formatUnit(minutes, "دقيقة واحدة", "دقيقتين", "دقائق", "دقيقة");
  } else if (absoluteSeconds < 24 * 60 * 60) {
    const hours = Math.floor(absoluteSeconds / (60 * 60));
    phrase = formatUnit(hours, "ساعة واحدة", "ساعتين", "ساعات", "ساعة");
  } else {
    const days = Math.floor(absoluteSeconds / (24 * 60 * 60));
    phrase = formatUnit(days, "يوم واحد", "يومين", "أيام", "يوم");
  }

  return deltaSeconds < 0 ? `بعد ${phrase}` : `منذ ${phrase}`;
}

export default function TrackingManager() {
  const [orders, setOrders] = useState<TrackingOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<TrackingOrder | null>(null);
  const [timeline, setTimeline] = useState<TrackingEvent[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isTimelineLoading, setIsTimelineLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [highlightedTimelineIds, setHighlightedTimelineIds] = useState<Set<string>>(
    () => new Set(),
  );
  const selectedOrderRef = useRef<TrackingOrder | null>(null);
  const timelineOrderIdRef = useRef<string | null>(null);
  const seenTimelineIdsRef = useRef<Set<string>>(new Set());
  const terminalTimelineLoadedOrderIdRef = useRef<string | null>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timelineContainerRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollToNewestRef = useRef(false);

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
        const orderPayload = await readResponse(response);
        const nextOrders = parseTrackingOrders(orderPayload);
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

        if (shouldFetchTimeline) {
          const timelineResponse = await fetch(
            `/api/admin/tracking?orderId=${encodeURIComponent(selectedOrderId)}`,
            { cache: "no-store", signal: controller.signal },
          );
          const timelinePayload = await readResponse(timelineResponse);
          const detail = parseTrackingTimeline(timelinePayload);
          if (!active) return;
          selectedOrderRef.current = detail.order;
          setSelectedOrder(detail.order);
          setTimeline(detail.events);

          const currentTimelineIds = new Set(detail.events.map(eventKey));
          if (timelineOrderIdRef.current !== selectedOrderId) {
            timelineOrderIdRef.current = selectedOrderId;
            seenTimelineIdsRef.current = currentTimelineIds;
            setHighlightedTimelineIds(new Set());
            shouldScrollToNewestRef.current = true;
          } else {
            const newTimelineIds = [...currentTimelineIds].filter(
              (id) => !seenTimelineIdsRef.current.has(id),
            );
            seenTimelineIdsRef.current = currentTimelineIds;
            if (newTimelineIds.length > 0) {
              setHighlightedTimelineIds(new Set(newTimelineIds));
              shouldScrollToNewestRef.current = true;
              if (highlightTimeoutRef.current) {
                clearTimeout(highlightTimeoutRef.current);
              }
              highlightTimeoutRef.current = setTimeout(() => {
                setHighlightedTimelineIds(new Set());
                highlightTimeoutRef.current = null;
              }, 2_500);
            }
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
          setIsTimelineLoading(false);
        }
      }
    };

    void load();
    const intervalId = window.setInterval(() => void load(), 3_000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(intervalId);
    };
  }, [selectedOrderId]);

  useEffect(() => {
    if (!shouldScrollToNewestRef.current || timeline.length === 0) return;
    const container = timelineContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    }
    shouldScrollToNewestRef.current = false;
  }, [selectedOrderId, timeline]);

  useEffect(
    () => () => {
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
    },
    [],
  );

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
    const knownCodes = new Set<string>(statusOptions.map(([code]) => code));
    for (const order of orders) knownCodes.add(order.statusCode);
    return [...knownCodes].map((code) => ({
      code,
      label: statusLabels[code] ?? code,
    }));
  }, [orders]);

  function selectOrder(order: TrackingOrder) {
    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
      highlightTimeoutRef.current = null;
    }
    selectedOrderRef.current = order;
    timelineOrderIdRef.current = null;
    seenTimelineIdsRef.current = new Set();
    terminalTimelineLoadedOrderIdRef.current = null;
    shouldScrollToNewestRef.current = true;
    setHighlightedTimelineIds(new Set());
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
    shouldScrollToNewestRef.current = false;
    setSelectedOrderId(null);
    setSelectedOrder(null);
    setTimeline([]);
    setIsTimelineLoading(false);
  }

  const sortedTimeline = [...timeline].sort(
    (left, right) =>
      new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
  );

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-7xl">
        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-teal-100">في السكة · لوحة الإدارة</p>
              <h1 className="mt-2 text-3xl font-extrabold">تتبع الطلبات</h1>
              <p className="mt-3 max-w-2xl leading-7 text-teal-50">
                تابع آخر تحديثات الطلبات وافتح أي طلب لمراجعة خطه الزمني الكامل.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-teal-50">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              تحديث تلقائي كل 3 ثوانٍ
            </div>
          </div>
        </header>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin"
            className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 font-bold text-teal-900 transition hover:border-teal-300"
          >
            العودة إلى لوحة الإدارة
          </Link>
          <div className="flex items-center gap-2 text-sm text-slate-500" aria-live="polite">
            <Activity className="h-4 w-4 text-teal-700" aria-hidden="true" />
            {isLoading ? "جارٍ تحميل الطلبات..." : `${orders.length} طلب في الصفحة`}
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div
          className={`mt-5 grid items-start gap-5 ${
            selectedOrder ? "xl:grid-cols-[minmax(0,1fr)_390px]" : ""
          }`}
        >
          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">أحدث الطلبات</h2>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="relative">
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
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white py-2 pe-9 ps-3 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 sm:w-56"
                  />
                </label>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  aria-label="تصفية حسب حالة الطلب"
                  className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                >
                  <option value="">كل الحالات</option>
                  {visibleStatuses.map(({ code, label }) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-right text-sm">
                <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3">رقم الطلب</th>
                    <th scope="col" className="px-4 py-3">العميل</th>
                    <th scope="col" className="px-4 py-3">المندوب</th>
                    <th scope="col" className="px-4 py-3">الحالة</th>
                    <th scope="col" className="px-4 py-3">آخر تحديث</th>
                    <th scope="col" className="px-4 py-3">آخر حدث</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                        جارٍ تحميل الطلبات...
                      </td>
                    </tr>
                  ) : filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                        لا توجد طلبات تطابق البحث أو التصفية.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => (
                      <tr
                        key={order.id}
                        tabIndex={0}
                        aria-selected={selectedOrderId === order.id}
                        onClick={() => selectOrder(order)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            selectOrder(order);
                          }
                        }}
                        className={`cursor-pointer outline-none transition hover:bg-teal-50/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 ${
                          selectedOrderId === order.id ? "bg-teal-50" : ""
                        }`}
                      >
                        <td className="whitespace-nowrap px-4 py-4 font-extrabold text-teal-900">
                          {order.orderNumber}
                        </td>
                        <td className="px-4 py-4 font-semibold text-slate-800">
                          {order.customerName || "—"}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          <span className="inline-flex items-center gap-2">
                            <Truck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                            {order.courierName || "لم يُسند بعد"}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${statusClassName(order.statusCode)}`}
                          >
                            {statusLabel(order.statusCode)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                          {formatDate(order.updatedAt)}
                        </td>
                        <td className="max-w-64 px-4 py-4 text-slate-600">
                          <span className="line-clamp-2">
                            {order.lastEvent?.note ||
                              (order.lastEvent ? eventLabels[order.lastEvent.type] ?? order.lastEvent.type : "لا توجد أحداث")}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {selectedOrder ? (
            <aside
              aria-label={`الخط الزمني للطلب ${selectedOrder.orderNumber}`}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-4"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
                <div>
                  <p className="text-xs font-bold text-teal-800">الخط الزمني للطلب</p>
                  <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                    {selectedOrder.orderNumber}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeTimeline}
                  aria-label="إغلاق الخط الزمني"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-5 text-sm sm:grid-cols-2 xl:grid-cols-1">
                <div className="flex items-center gap-2 text-slate-700">
                  <UserRound className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>{selectedOrder.customerName || "العميل غير مسجل"}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Truck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>{selectedOrder.courierName || "لم يُسند إلى مندوب"}</span>
                </div>
                <div className="sm:col-span-2 xl:col-span-1">
                  <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${statusClassName(selectedOrder.statusCode)}`}>
                    {statusLabel(selectedOrder.statusCode)}
                  </span>
                </div>
              </div>

              <div
                ref={timelineContainerRef}
                className="max-h-[65vh] overflow-y-auto p-5"
              >
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h3 className="font-extrabold text-slate-900">الأحداث وتغييرات الحالة</h3>
                  {isTimelineLoading ? (
                    <RefreshCw className="h-4 w-4 animate-spin text-teal-700" aria-label="جارٍ تحديث الخط الزمني" />
                  ) : null}
                </div>

                {isTimelineLoading && sortedTimeline.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    جارٍ تحميل الخط الزمني...
                  </p>
                ) : sortedTimeline.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    لا توجد أحداث مسجلة لهذا الطلب.
                  </p>
                ) : (
                  <ol className="space-y-0">
                    {sortedTimeline.map((event, index) => (
                      <li key={eventKey(event)} className="relative flex gap-3 pb-5 last:pb-0">
                        {index < sortedTimeline.length - 1 ? (
                          <span
                            aria-hidden="true"
                            className="absolute right-[9px] top-5 h-[calc(100%-12px)] w-px bg-slate-200"
                          />
                        ) : null}
                        <span
                          className={`relative mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            eventActorType(event) === "customer"
                              ? "border-amber-500 bg-amber-50"
                              : eventActorType(event) === "courier"
                                ? "border-blue-500 bg-blue-50"
                                : eventActorType(event) === "admin"
                                  ? "border-violet-500 bg-violet-50"
                                  : "border-slate-400 bg-slate-100"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              eventActorType(event) === "customer"
                                ? "bg-amber-600"
                                : eventActorType(event) === "courier"
                                  ? "bg-blue-600"
                                  : eventActorType(event) === "admin"
                                    ? "bg-violet-600"
                                    : "bg-slate-500"
                            }`}
                          />
                        </span>
                        <div
                          className={`min-w-0 flex-1 rounded-xl border p-3 transition-colors ${eventActorClassName(event)} ${
                            highlightedTimelineIds.has(eventKey(event))
                              ? "animate-pulse ring-2 ring-teal-300"
                              : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="font-bold">{eventLabel(event)}</p>
                            <div className="text-left text-[11px] leading-5 text-slate-600">
                              <time
                                className="inline-flex items-center gap-1 font-semibold"
                                dateTime={event.createdAt}
                                title={formatDate(event.createdAt)}
                              >
                                <Clock3 className="h-3 w-3" aria-hidden="true" />
                                {formatRelativeTime(event.createdAt)}
                              </time>
                              <p>{formatDate(event.createdAt)}</p>
                            </div>
                          </div>
                          <p
                            className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${eventActorBadgeClassName(event)}`}
                          >
                            {eventActor(event)}
                          </p>
                          {event.note ? (
                            <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-white/70 p-3 text-sm leading-6 text-slate-700">
                              {event.note}
                            </p>
                          ) : null}
                          <p className="mt-1 text-[11px] text-slate-400">
                            {event.source === "order_event" ? "حدث طلب" : "تغيير حالة"}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </aside>
          ) : null}
        </div>
      </div>
    </main>
  );
}
