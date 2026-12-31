"use client";

import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { useEffect, useState } from "react";

const PAGE_SIZE = 10;
const POLL_INTERVAL_MS = 25_000;

const statusFilters = [
  { value: "all", label: "كل الحالات" },
  { value: "new", label: "جديد" },
  { value: "assigned", label: "تم التعيين" },
  { value: "in_transit", label: "في الطريق" },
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
  priceEgp: string | null;
  status: { code: string; nameAr: string };
};
type InboxData = {
  orders: MerchantOrder[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

function isOrderStatusFilter(value: string): value is OrderStatusFilter {
  return statusFilters.some((filter) => filter.value === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseInboxData(value: unknown): InboxData {
  if (!isRecord(value) || !Array.isArray(value.orders) || !isRecord(value.pagination)) {
    throw new Error("استجابة سجل الطلبات غير صالحة.");
  }

  const { page, pageSize, total, totalPages } = value.pagination;
  if (
    typeof page !== "number" ||
    !Number.isSafeInteger(page) ||
    typeof pageSize !== "number" ||
    !Number.isSafeInteger(pageSize) ||
    typeof total !== "number" ||
    !Number.isSafeInteger(total) ||
    typeof totalPages !== "number" ||
    !Number.isSafeInteger(totalPages)
  ) {
    throw new Error("بيانات تصفح سجل الطلبات غير صالحة.");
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
      (item.priceEgp !== null && typeof item.priceEgp !== "string") ||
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
      priceEgp: item.priceEgp,
      status: { code: item.status.code, nameAr: item.status.nameAr },
    };
  });

  return {
    orders,
    pagination: { page, pageSize, total, totalPages },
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
    picking_up: "تم التعيين",
    picked_up: "جاري توصيل الطلب للعميل",
    in_transit: "في الطريق",
    delivering: "في الطريق",
    delivered: "تم التوصيل",
    failed: "لم يتم التوصيل",
    rejected: "لم يتم التوصيل",
    cancelled: "ملغي",
  };
  return labels[status.code] ?? status.nameAr;
}

function getStatusClassName(statusCode: string) {
  if (statusCode === "delivered") return "bg-emerald-50 text-emerald-800";
  if (["failed", "rejected"].includes(statusCode)) {
    return "bg-red-50 text-red-800";
  }
  if (statusCode === "cancelled") return "bg-slate-100 text-slate-700";
  if (["picked_up", "in_transit", "delivering"].includes(statusCode)) {
    return "bg-sky-50 text-sky-800";
  }
  if (["assigned", "courier_assigned", "picking_up", "picked_up"].includes(statusCode)) {
    return "bg-teal-50 text-teal-800";
  }
  return "bg-amber-50 text-amber-900";
}

const dateFormatter = new Intl.DateTimeFormat("ar-EG", {
  dateStyle: "medium",
  timeStyle: "short",
});
const currencyFormatter = new Intl.NumberFormat("ar-EG", {
  style: "currency",
  currency: "EGP",
  maximumFractionDigits: 2,
});

export default function MerchantOrderInbox({ token }: { token: string }) {
  const [orders, setOrders] = useState<MerchantOrder[]>([]);
  const [pagination, setPagination] = useState<InboxData["pagination"]>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [status, setStatus] = useState<OrderStatusFilter>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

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
  }, [token, page, status, debouncedSearch, refreshVersion]);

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

  return (
    <section
      aria-labelledby="merchant-order-inbox-title"
      className="mb-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-teal-800">
            <ClipboardList aria-hidden="true" className="h-5 w-5" />
            <h2 id="merchant-order-inbox-title" className="text-xl font-black text-gray-950">
              سجل الطلبات
            </h2>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            {pagination.total} طلب · يتحدث تلقائيًا كل 25 ثانية
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setIsRefreshing(true);
              setRefreshVersion((current) => current + 1);
            }}
            disabled={isRefreshing}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-teal-200 px-3 text-sm font-bold text-teal-800 transition hover:bg-teal-50 disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
            />
            تحديث
          </button>
          <button
            type="button"
            onClick={goToNewOrder}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-orange-500 px-3 text-sm font-bold text-white transition hover:bg-orange-600"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            طلب جديد
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 px-3 focus-within:border-teal-500 focus-within:ring-4 focus-within:ring-teal-50">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-400" />
          <span className="sr-only">ابحث برقم الطلب أو العميل أو منطقة التسليم</span>
          <input
            type="search"
            value={search}
            onChange={(event) => changeSearch(event.target.value)}
            placeholder="ابحث برقم الطلب أو العميل أو المنطقة"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
          />
        </label>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 px-3 text-sm font-semibold text-gray-600 focus-within:border-teal-500">
          <span>الحالة</span>
          <select
            value={status}
            onChange={(event) => {
              const nextStatus = event.target.value;
              if (isOrderStatusFilter(nextStatus)) changeStatus(nextStatus);
            }}
            className="min-w-32 flex-1 bg-transparent py-2 font-bold text-gray-900 outline-none"
          >
            {statusFilters.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="mt-4 rounded-xl bg-gray-50 p-8 text-center text-sm font-semibold text-gray-500">
          جارٍ تحميل الطلبات...
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-gray-200 bg-gray-50 p-8 text-center text-sm text-gray-500">
          لا توجد طلبات تطابق البحث أو الحالة المحددة.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {orders.map((order) => (
            <article
              key={order.id}
              className="rounded-xl border border-gray-100 bg-gray-50/70 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-extrabold text-gray-950" dir="ltr">
                    {order.orderNumber}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {dateFormatter.format(new Date(order.createdAt))}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${getStatusClassName(order.status.code)}`}
                >
                  {getStatusLabel(order.status)}
                </span>
              </div>
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <p className="text-gray-700">
                  <span className="font-bold text-gray-500">التسليم: </span>
                  {order.dropoffAreaName ?? "منطقة غير محددة"}
                  {order.dropoffAreaName && ` - ${order.dropoffGovernorateName}`}
                </p>
                <p className="text-gray-700">
                  <span className="font-bold text-gray-500">العميل: </span>
                  {order.customerName || order.customerPhone || "غير مسجل"}
                  {order.customerName && order.customerPhone && (
                    <span className="mr-1 text-gray-500" dir="ltr">
                      ({order.customerPhone})
                    </span>
                  )}
                </p>
                <p className="font-extrabold text-teal-800 sm:col-span-2">
                  {order.priceEgp === null
                    ? "السعر غير متاح"
                    : currencyFormatter.format(Number(order.priceEgp))}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <nav
          aria-label="صفحات سجل الطلبات"
          className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-4"
        >
          <button
            type="button"
            onClick={() => changePage(Math.max(1, page - 1))}
            disabled={page <= 1 || isLoading}
            className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-gray-200 px-3 text-sm font-bold text-gray-700 disabled:opacity-40"
          >
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
            السابق
          </button>
          <span className="text-sm font-semibold text-gray-600">
            صفحة {pagination.page} من {pagination.totalPages}
          </span>
          <button
            type="button"
            onClick={() => changePage(page + 1)}
            disabled={page >= pagination.totalPages || isLoading}
            className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-gray-200 px-3 text-sm font-bold text-gray-700 disabled:opacity-40"
          >
            التالي
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </button>
        </nav>
      )}
    </section>
  );
}
