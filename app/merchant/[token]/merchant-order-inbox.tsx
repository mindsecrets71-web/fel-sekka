"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clipboard,
  ClipboardList,
  MapPin,
  PackageCheck,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { useEffect, useState } from "react";

const PAGE_SIZE = 10;
const POLL_INTERVAL_MS = 25_000;

const statusFilters = [
  { value: "all", label: "كل الحالات" },
  { value: "new", label: "جديد" },
  { value: "in_progress", label: "قيد التنفيذ" },
  { value: "delivered", label: "تم التوصيل" },
  { value: "not_delivered", label: "لم يتم التوصيل" },
  { value: "cancelled", label: "ملغي" },
] as const;

type OrderStatusFilter = (typeof statusFilters)[number]["value"];
type MerchantOrder = {
  id: string;
  orderNumber: string;
  createdAt: string;
  customerName: string | null;
  customerPhone: string | null;
  dropoffAreaName: string | null;
  dropoffGovernorateName: string;
  status: { code: string; nameAr: string };
};
type OrderStats = {
  todayOrders: number;
  inProgress: number;
  inProgressToday: number;
  deliveredToday: number;
};
type InboxData = {
  orders: MerchantOrder[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  stats: OrderStats;
};
type ToastTone = "success" | "error";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseInboxData(value: unknown): InboxData {
  if (
    !isRecord(value) ||
    !Array.isArray(value.orders) ||
    !isRecord(value.pagination) ||
    !isRecord(value.stats)
  ) {
    throw new Error("استجابة سجل الطلبات غير صالحة.");
  }

  const { page, pageSize, total, totalPages } = value.pagination;
  const { todayOrders, inProgress, inProgressToday, deliveredToday } =
    value.stats;
  if (
    typeof page !== "number" ||
    !Number.isSafeInteger(page) ||
    typeof pageSize !== "number" ||
    !Number.isSafeInteger(pageSize) ||
    typeof total !== "number" ||
    !Number.isSafeInteger(total) ||
    typeof totalPages !== "number" ||
    !Number.isSafeInteger(totalPages) ||
    typeof todayOrders !== "number" ||
    !Number.isSafeInteger(todayOrders) ||
    typeof inProgress !== "number" ||
    !Number.isSafeInteger(inProgress) ||
    typeof inProgressToday !== "number" ||
    !Number.isSafeInteger(inProgressToday) ||
    typeof deliveredToday !== "number" ||
    !Number.isSafeInteger(deliveredToday)
  ) {
    throw new Error("بيانات سجل الطلبات غير صالحة.");
  }

  const orders = value.orders.map((item): MerchantOrder => {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.orderNumber !== "string" ||
      typeof item.createdAt !== "string" ||
      (item.customerName !== null && typeof item.customerName !== "string") ||
      (item.customerPhone !== null && typeof item.customerPhone !== "string") ||
      (item.dropoffAreaName !== null && typeof item.dropoffAreaName !== "string") ||
      typeof item.dropoffGovernorateName !== "string" ||
      !isRecord(item.status) ||
      typeof item.status.code !== "string" ||
      typeof item.status.nameAr !== "string"
    ) {
      throw new Error("بيانات أحد الطلبات غير صالحة.");
    }

    return {
      id: item.id,
      orderNumber: item.orderNumber,
      createdAt: item.createdAt,
      customerName: item.customerName,
      customerPhone: item.customerPhone,
      dropoffAreaName: item.dropoffAreaName,
      dropoffGovernorateName: item.dropoffGovernorateName,
      status: { code: item.status.code, nameAr: item.status.nameAr },
    };
  });

  return {
    orders,
    pagination: { page, pageSize, total, totalPages },
    stats: { todayOrders, inProgress, inProgressToday, deliveredToday },
  };
}

async function readError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  return isRecord(body) && typeof body.error === "string"
    ? body.error
    : "تعذر تحميل سجل الطلبات.";
}

function getStatusLabel(status: MerchantOrder["status"]) {
  const labels: Record<string, string> = {
    received: "جديد",
    waiting_assignment: "جديد",
    assigned: "تم التعيين",
    courier_assigned: "تم التعيين",
    picking_up: "المندوب في طريقه للمحل",
    picked_up: "جاري توصيل الطلب للعميل",
    in_transit: "في الطريق",
    delivering: "في الطريق",
    delivered: "تم التوصيل",
    awaiting_customer: "لم يتم التوصيل - بانتظار رد العميل",
    failed: "لم يتم التوصيل",
    rejected: "لم يتم التوصيل",
    disputed: "قيد المراجعة",
    escalated: "قيد المراجعة",
    reviewing: "قيد المراجعة",
    cancelled: "ملغي",
  };
  return labels[status.code] ?? status.nameAr;
}

function getStatusClassName(statusCode: string) {
  if (statusCode === "delivered") return "bg-emerald-100 text-emerald-800";
  if (["failed", "rejected", "awaiting_customer"].includes(statusCode)) {
    return "bg-red-100 text-red-800";
  }
  if (statusCode === "cancelled") return "bg-slate-100 text-slate-700";
  if (["disputed", "escalated", "reviewing"].includes(statusCode)) {
    return "bg-amber-100 text-amber-900";
  }
  if (["picked_up", "in_transit", "delivering"].includes(statusCode)) {
    return "bg-sky-100 text-sky-800";
  }
  if (["assigned", "courier_assigned", "picking_up"].includes(statusCode)) {
    return "bg-teal-100 text-teal-800";
  }
  return "bg-blue-100 text-blue-800";
}

const dateFormatter = new Intl.DateTimeFormat("ar-EG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});

export default function MerchantOrderInbox({
  token,
  pickupLatitude,
  pickupLongitude,
  onToast,
  refreshSignal,
}: {
  token: string;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  onToast: (message: string, tone: ToastTone) => void;
  refreshSignal: number;
}) {
  const [orders, setOrders] = useState<MerchantOrder[]>([]);
  const [pagination, setPagination] = useState<InboxData["pagination"]>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [stats, setStats] = useState<OrderStats | null>(null);
  const [status, setStatus] = useState<OrderStatusFilter>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [openedOrderIds, setOpenedOrderIds] = useState<Set<string>>(
    () => new Set(),
  );

  useEffect(() => {
    let timer: number | undefined;
    try {
      const saved = window.localStorage.getItem(`merchant-opened-orders:${token}`);
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      if (Array.isArray(parsed)) {
        const ids = new Set(
          parsed.filter((value): value is string => typeof value === "string"),
        );
        timer = window.setTimeout(() => setOpenedOrderIds(ids), 0);
      }
    } catch (loadError) {
      console.warn("Could not load merchant order read markers.", {
        errorType: loadError instanceof Error ? loadError.name : "unknown",
      });
    }
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [token]);

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    async function loadOrders() {
      controller = new AbortController();
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
        status,
        q: debouncedSearch,
      });

      try {
        const response = await fetch(
          `/api/merchant/${encodeURIComponent(token)}/orders?${params}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!response.ok) throw new Error(await readError(response));
        const data = parseInboxData(await response.json());
        if (active) {
          setOrders(data.orders);
          setPagination(data.pagination);
          setStats(data.stats);
          setError(null);
        }
      } catch (loadError) {
        if (active && !controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "تعذر تحميل سجل الطلبات.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
          setIsRefreshing(false);
          timer = window.setTimeout(() => void loadOrders(), POLL_INTERVAL_MS);
        }
      }
    }

    void loadOrders();

    return () => {
      active = false;
      controller?.abort();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [token, page, status, debouncedSearch, refreshVersion, refreshSignal]);

  function changeStatus(value: OrderStatusFilter) {
    setIsLoading(true);
    setStatus(value);
    setPage(1);
  }

  function changeSearch(value: string) {
    setIsLoading(true);
    setSearch(value);
    setPage(1);
  }

  function changePage(nextPage: number) {
    setIsLoading(true);
    setPage(nextPage);
  }

  function goToNewOrder() {
    document
      .getElementById("merchant-order-form")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function markOrderOpened(orderId: string) {
    const next = new Set(openedOrderIds);
    next.add(orderId);
    setOpenedOrderIds(next);
    try {
      window.localStorage.setItem(
        `merchant-opened-orders:${token}`,
        JSON.stringify([...next].slice(-300)),
      );
    } catch (saveError) {
      console.warn("Could not save merchant order read marker.", {
        errorType: saveError instanceof Error ? saveError.name : "unknown",
      });
    }
  }

  async function copyOrderNumber(orderNumber: string) {
    try {
      await navigator.clipboard.writeText(orderNumber);
      onToast("تم نسخ رقم الطلب.", "success");
    } catch {
      onToast("تعذر النسخ. يمكنك تحديد رقم الطلب ونسخه يدويًا.", "error");
    }
  }

  const directionsUrl =
    pickupLatitude !== null && pickupLongitude !== null
      ? `https://www.google.com/maps/dir/?api=1&destination=${pickupLatitude},${pickupLongitude}`
      : null;

  return (
    <section
      aria-labelledby="merchant-order-inbox-title"
      className="rounded-3xl border border-teal-50 bg-white p-4 shadow-[0_16px_50px_-36px_rgba(15,118,110,0.5)] sm:p-6 lg:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-800">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50">
              <ClipboardList aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="merchant-order-inbox-title"
                className="text-xl font-black text-gray-950 sm:text-2xl"
              >
                صندوق الطلبات
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 sm:text-sm">
                {pagination.total} طلب · تحديث تلقائي كل 25 ثانية
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsRefreshing(true);
            setRefreshVersion((current) => current + 1);
          }}
          disabled={isRefreshing}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-teal-200 px-3 text-sm font-bold text-teal-800 transition hover:bg-teal-50 disabled:opacity-60"
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
          />
          تحديث
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            label: "طلبات اليوم",
            value: stats?.todayOrders,
            icon: CalendarDays,
            color: "bg-sky-50 text-sky-700",
          },
          {
            label: "قيد التنفيذ",
            value: stats?.inProgress,
            icon: Truck,
            color: "bg-amber-50 text-amber-700",
          },
          {
            label: "تم التوصيل اليوم",
            value: stats?.deliveredToday,
            icon: PackageCheck,
            color: "bg-emerald-50 text-emerald-700",
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="flex min-h-[84px] items-center justify-between rounded-2xl border border-gray-100 bg-gray-50/80 px-4 py-3"
            >
              <div>
                <p className="text-xs font-bold text-gray-500">{stat.label}</p>
                {stat.value === undefined ? (
                  <div className="mt-2 h-6 w-12 animate-pulse rounded-md bg-gray-200" />
                ) : (
                  <p className="mt-1 text-2xl font-black tabular-nums text-gray-950">
                    {stat.value}
                  </p>
                )}
              </div>
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${stat.color}`}>
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
            </div>
          );
        })}
      </div>

      {stats && stats.inProgress > 0 && (
        <div className="mt-4 rounded-2xl border border-teal-100 bg-teal-50/70 p-4">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-bold text-teal-950">الطلبات التي تحتاج متابعة</span>
            <span className="font-black text-teal-800">
              {stats.inProgress} طلب
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="نسبة الطلبات قيد التنفيذ من إجمالي طلبات اليوم"
            aria-valuemin={0}
            aria-valuemax={Math.max(stats.todayOrders, 1)}
            aria-valuenow={stats.inProgressToday}
            className="mt-3 h-2 overflow-hidden rounded-full bg-white"
          >
            <div
              className="h-full rounded-full bg-teal-600 transition-[width] duration-500"
              style={{
                width: `${
                  stats.todayOrders === 0
                    ? 0
                    : Math.min(
                        100,
                        (stats.inProgressToday / stats.todayOrders) * 100,
                      )
                }%`,
              }}
            />
          </div>
          <p className="mt-2 text-xs font-semibold text-teal-800">
            {stats.inProgressToday} من {stats.todayOrders} طلب اليوم قيد التنفيذ
          </p>
        </div>
      )}

      <div className="mt-5 grid gap-3">
        <label className="flex min-h-12 items-center gap-3 rounded-2xl border border-gray-200 px-4 transition focus-within:border-teal-500 focus-within:ring-4 focus-within:ring-teal-50">
          <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-gray-400" />
          <span className="sr-only">ابحث برقم الطلب أو العميل أو منطقة التسليم</span>
          <input
            type="search"
            value={search}
            onChange={(event) => changeSearch(event.target.value)}
            placeholder="ابحث برقم الطلب أو اسم العميل أو المنطقة"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
          />
        </label>

        <div
          role="group"
          aria-label="تصفية الطلبات حسب الحالة"
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
        >
          {statusFilters.map((filter) => {
            const selected = status === filter.value;
            return (
              <button
                key={filter.value}
                type="button"
                aria-pressed={selected}
                onClick={() => changeStatus(filter.value)}
                className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-bold transition ${
                  selected
                    ? "bg-teal-800 text-white shadow-sm"
                    : "border border-gray-200 bg-white text-gray-600 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-900"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm font-semibold text-red-800"
        >
          <span className="flex items-center gap-2">
            <CircleAlert aria-hidden="true" className="h-5 w-5 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => {
              setIsRefreshing(true);
              setRefreshVersion((current) => current + 1);
            }}
            className="font-black underline underline-offset-2"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      <div className="mt-5">
        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="جارٍ تحميل الطلبات">
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="min-h-56 animate-pulse rounded-2xl border border-gray-100 bg-gray-50 p-5"
              >
                <div className="h-5 w-32 rounded bg-gray-200" />
                <div className="mt-4 h-4 w-24 rounded bg-gray-200" />
                <div className="mt-7 h-4 w-40 rounded bg-gray-200" />
                <div className="mt-3 h-4 w-28 rounded bg-gray-200" />
                <div className="mt-6 h-10 rounded-xl bg-gray-200" />
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-teal-200 bg-gradient-to-br from-teal-50/80 to-white px-5 py-10 text-center sm:py-14">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-teal-700 shadow-sm">
              <ShoppingBag aria-hidden="true" className="h-8 w-8" />
            </span>
            <h3 className="mt-4 text-lg font-black text-gray-950">
              {search || status !== "all"
                ? "لا توجد طلبات مطابقة"
                : "صندوقك جاهز لأول طلب"}
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-600">
              {search || status !== "all"
                ? "جرّب تغيير البحث أو اختيار حالة أخرى."
                : "ابدأ بطلب توصيل جديد، وسنساعدك على متابعة كل خطوة."}
            </p>
            <button
              type="button"
              onClick={goToNewOrder}
              className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-800 px-5 text-sm font-extrabold text-white transition hover:bg-teal-900"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              إنشاء طلب جديد
            </button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {orders.map((order, index) => {
                const isNew =
                  ["received", "waiting_assignment"].includes(order.status.code) &&
                  !openedOrderIds.has(order.id);
                const area = [
                  order.dropoffAreaName,
                  order.dropoffGovernorateName,
                ]
                  .filter(Boolean)
                  .join(" - ");

                return (
                  <motion.article
                    key={order.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, delay: Math.min(index * 0.035, 0.14) }}
                    whileHover={{ y: -3 }}
                    className="flex min-h-[270px] flex-col rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-shadow hover:border-teal-100 hover:shadow-lg hover:shadow-teal-900/5 sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-black text-gray-950" dir="ltr">
                            {order.orderNumber}
                          </p>
                          {isNew && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-black text-blue-700">
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                              جديد
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-gray-500">
                          <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
                          {dateFormatter.format(new Date(order.createdAt))}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${getStatusClassName(order.status.code)}`}
                      >
                        {getStatusLabel(order.status)}
                      </span>
                    </div>

                    <div className="mt-5 space-y-3 border-t border-gray-100 pt-4 text-sm">
                      <p className="flex items-start gap-2 text-gray-700">
                        <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                        <span className="min-w-0">
                          <span className="block text-[11px] font-bold text-gray-400">
                            منطقة التسليم
                          </span>
                          <span className="font-bold">
                            {area || "منطقة غير محددة"}
                          </span>
                        </span>
                      </p>
                      <p className="flex items-center gap-2 text-gray-700">
                        <Phone aria-hidden="true" className="h-4 w-4 shrink-0 text-teal-700" />
                        {order.customerName || "العميل"}
                        {order.customerPhone && (
                          <span className="mr-auto text-xs text-gray-500" dir="ltr">
                            {order.customerPhone}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="mt-auto grid grid-cols-2 gap-2 pt-5">
                      <Link
                        href={`/merchant/${encodeURIComponent(token)}/track/${encodeURIComponent(order.orderNumber)}`}
                        onClick={() => markOrderOpened(order.id)}
                        className="col-span-2 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-teal-800 px-3 text-sm font-extrabold text-white transition hover:bg-teal-900"
                      >
                        متابعة الطلب
                        <ArrowUpLeft aria-hidden="true" className="h-4 w-4" />
                      </Link>
                      {order.customerPhone ? (
                        <a
                          href={`tel:${order.customerPhone.replace(/[^\d+]/g, "")}`}
                          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-gray-200 px-2 text-xs font-bold text-gray-700 transition hover:border-teal-200 hover:bg-teal-50"
                        >
                          <Phone aria-hidden="true" className="h-4 w-4 text-teal-700" />
                          اتصال
                        </a>
                      ) : (
                        <span className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-gray-100 px-2 text-xs font-bold text-gray-400">
                          <Phone aria-hidden="true" className="h-4 w-4" />
                          لا يوجد رقم
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void copyOrderNumber(order.orderNumber)}
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-gray-200 px-2 text-xs font-bold text-gray-700 transition hover:border-teal-200 hover:bg-teal-50"
                      >
                        <Clipboard aria-hidden="true" className="h-4 w-4 text-teal-700" />
                        نسخ الرقم
                      </button>
                      {directionsUrl ? (
                        <a
                          href={directionsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="col-span-2 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
                        >
                          <MapPin aria-hidden="true" className="h-4 w-4" />
                          اتجاهات المحل
                        </a>
                      ) : (
                        <span className="col-span-2 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-gray-50 px-2 text-xs font-bold text-gray-400">
                          <MapPin aria-hidden="true" className="h-4 w-4" />
                          موقع المحل غير محدد
                        </span>
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {pagination.totalPages > 1 && (
        <nav
          aria-label="صفحات سجل الطلبات"
          className="mt-5 flex items-center justify-between gap-3 border-t border-gray-100 pt-4"
        >
          <button
            type="button"
            onClick={() => changePage(Math.max(1, page - 1))}
            disabled={page <= 1 || isLoading}
            className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-gray-200 px-3 text-sm font-bold text-gray-700 transition hover:bg-gray-50 disabled:opacity-40"
          >
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
            السابق
          </button>
          <span className="text-sm font-bold text-gray-600">
            صفحة {pagination.page} من {pagination.totalPages}
          </span>
          <button
            type="button"
            onClick={() => changePage(page + 1)}
            disabled={page >= pagination.totalPages || isLoading}
            className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-gray-200 px-3 text-sm font-bold text-gray-700 transition hover:bg-gray-50 disabled:opacity-40"
          >
            التالي
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </button>
        </nav>
      )}
    </section>
  );
}
