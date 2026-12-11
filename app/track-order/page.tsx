"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  canCancelCustomerOrder,
  canSubmitOrderRating,
  CUSTOMER_ORDER_STATUS_STEPS,
  getCustomerOrderStageIndex,
  getCustomerOrderStatusLabel,
} from "@/lib/order-workflow";

type OrderStatus = { code: string; nameAr: string };
type OrderHistoryEntry = {
  createdAt: string;
  note: string | null;
  status: OrderStatus;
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
  courier: { fullName: string; phone: string } | null;
  rating: { stars: number | null; comment: string | null; createdAt: string } | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStatus(value: unknown): value is OrderStatus {
  return (
    isRecord(value) &&
    typeof value.code === "string" &&
    typeof value.nameAr === "string"
  );
}

function isTrackedOrder(value: unknown): value is TrackedOrder {
  if (!isRecord(value)) return false;
  const nullableString = (item: unknown) => item === null || typeof item === "string";
  const courierValid =
    value.courier === null ||
    (isRecord(value.courier) &&
      typeof value.courier.fullName === "string" &&
      typeof value.courier.phone === "string");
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
    courierValid &&
    ratingValid
  );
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

function getCustomerStatusMessage(statusCode: string) {
  switch (statusCode) {
    case "received":
      return {
        text: "✅ تم استلام طلبك بنجاح. مندوبنا هيتصل بيك خلال دقائق لتأكيد الطلب.",
        className: "bg-blue-50 text-blue-800",
      };
    case "picking_up":
    case "waiting_courier":
    case "courier_assigned":
    case "reviewing":
      return {
        text: "🚴 المندوب في الطريق إليك لاستلام الطلب.",
        className: "bg-amber-50 text-amber-800",
      };
    case "picked_up":
    case "in_transit":
    case "delivering":
      return {
        text: "📦 المندوب استلم الشحنة وفي الطريق للتسليم.",
        className: "bg-indigo-50 text-indigo-800",
      };
    case "delivered":
      return {
        text: "🎉 تم توصيل طلبك بنجاح، شكراً لاستخدامك فالسكة.",
        className: "bg-emerald-50 font-bold text-emerald-800",
      };
    default:
      return null;
  }
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#effbfa] p-6 text-teal-900" dir="rtl">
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
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedStars, setSelectedStars] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingError, setRatingError] = useState("");
  const [ratingMessage, setRatingMessage] = useState("");
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const loadingRef = useRef(false);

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
    }, 15000);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [fetchOrders, status]);

  const requestedOrderNumber = searchParams.get("orderNumber") ?? "";
  const selectedOrderNumber = requestedOrderNumber || orders[0]?.orderNumber || "";
  const createdOrderNumber =
    searchParams.get("created") === "1" ? requestedOrderNumber : "";

  const selectedOrder = orders.find((order) => order.orderNumber === selectedOrderNumber) ?? null;
  const selectedStageIndex = selectedOrder
    ? getCustomerOrderStageIndex(selectedOrder.status.code)
    : -1;
  const selectedStatusLabel = selectedOrder
    ? getCustomerOrderStatusLabel(selectedOrder.status.code) ?? selectedOrder.status.nameAr
    : "";
  const statusMessage = selectedOrder
    ? getCustomerStatusMessage(selectedOrder.status.code)
    : null;
  const showCreatedMessage =
    createdOrderNumber !== "" &&
    selectedOrder?.orderNumber === createdOrderNumber;

  function selectOrder(orderNumber: string) {
    setIsCancelDialogOpen(false);
    setCancelError("");
    setRatingError("");
    setRatingMessage("");
    setSelectedStars(0);
    setRatingComment("");
    router.push(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`, { scroll: false });
  }

  async function cancelSelectedOrder() {
    setCancelError("");
    if (!selectedOrder || !canCancelCustomerOrder(selectedOrder.status.code)) {
      setCancelError("لا يمكن إلغاء الطلب بعد بدء تنفيذه.");
      return;
    }

    setIsCancellingOrder(true);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(selectedOrder.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, "تعذر إلغاء الطلب."));
      }

      const result: unknown = await response.json().catch(() => null);
      if (!isRecord(result)) {
        throw new Error("تعذر قراءة حالة الطلب بعد الإلغاء.");
      }
      const cancelledStatus = result.status;
      if (!isStatus(cancelledStatus)) {
        throw new Error("تعذر قراءة حالة الطلب بعد الإلغاء.");
      }

      setOrders((currentOrders) =>
        currentOrders.map((order) =>
          order.id === selectedOrder.id ? { ...order, status: cancelledStatus } : order,
        ),
      );
      setIsCancelDialogOpen(false);
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : "تعذر إلغاء الطلب.");
    } finally {
      setIsCancellingOrder(false);
    }
  }

  async function submitRating(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRatingError("");
    setRatingMessage("");
    if (
      !selectedOrder ||
      !canSubmitOrderRating(selectedOrder.status.code, selectedOrder.rating !== null)
    ) {
      setRatingError("يمكنك تقييم الطلب بعد توصيله فقط.");
      return;
    }
    if (selectedStars < 1 || selectedStars > 5) {
      setRatingError("اختر تقييمًا من نجمة إلى خمس نجوم.");
      return;
    }

    setIsSubmittingRating(true);
    try {
      const response = await fetch("/api/ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: selectedOrder.id,
          stars: selectedStars,
          comment: ratingComment.trim(),
        }),
      });
      if (!response.ok) throw new Error(await readError(response, "تعذر حفظ التقييم."));

      setRatingMessage("شكرًا لك، تم حفظ تقييمك.");
      setRatingComment("");
      try {
        setOrders(await fetchOrders());
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : "تعذر تحديث حالة التقييم.");
      }
    } catch (error) {
      setRatingError(error instanceof Error ? error.message : "تعذر حفظ التقييم.");
    } finally {
      setIsSubmittingRating(false);
    }
  }

  if (status === "loading" || status === "unauthenticated") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#effbfa] p-6 text-teal-900" dir="rtl">
        جارٍ التحقق من تسجيل الدخول...
      </main>
    );
  }

  // حساب نسبة التقدم
  const progressPercentage = selectedOrder
    ? Math.max(0, Math.min(100, ((selectedStageIndex + 1) / CUSTOMER_ORDER_STATUS_STEPS.length) * 100))
    : 0;

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-6 text-slate-800 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-4xl">
        
        {/* الهيدر */}
        <header className="text-center mb-6">
          <h1 className="text-2xl font-extrabold text-teal-900">متابعة طلباتك</h1>
          <p className="text-sm text-gray-500 mt-1">تابع حالة طلبك لحظة بلحظة</p>
        </header>

        {showCreatedMessage && (
          <div className="mb-5 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-center">
            <p className="font-bold text-emerald-800">تم إرسال طلبك بنجاح</p>
            <p className="text-sm text-emerald-700 mt-1">
              رقم الطلب:{" "}
              <strong dir="ltr">
                {formatCustomerOrderNumber(selectedOrder.orderNumber)}
              </strong>
            </p>
          </div>
        )}

        {loadError && (
          <div className="mb-5 rounded-xl bg-red-50 border border-red-200 p-4 text-center text-red-800 text-sm">
            {loadError}
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
          
          {/* قائمة الطلبات */}
          <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-extrabold text-gray-800">طلباتي</h2>
              <Link
                href="/create-order"
                className="text-xs font-bold bg-orange-500 text-white px-3 py-1.5 rounded-lg hover:bg-orange-600 transition"
              >
                + طلب جديد
              </Link>
            </div>

            {isLoading ? (
              <p className="text-center text-sm text-gray-500 py-6">جارٍ التحميل...</p>
            ) : orders.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-sm text-gray-500">لا توجد طلبات سابقة</p>
                <Link href="/create-order" className="mt-3 inline-block text-teal-600 font-bold text-sm">إنشاء طلب جديد</Link>
              </div>
            ) : (
              <ul className="space-y-2">
                {orders.map((order) => (
                  <li key={order.orderNumber}>
                    <button
                      type="button"
                      onClick={() => selectOrder(order.orderNumber)}
                      className={`w-full rounded-xl border p-3 text-right transition ${
                        order.orderNumber === selectedOrderNumber
                          ? "border-teal-500 bg-teal-50"
                          : "border-gray-200 bg-white hover:border-teal-300"
                      }`}
                    >
                      <span className="block whitespace-nowrap font-bold text-sm text-gray-900" dir="ltr">
                        {formatCustomerOrderNumber(order.orderNumber)}
                      </span>
                      <span className="mt-1 block text-[10px] text-gray-500">{formatDate(order.createdAt)}</span>
                      <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        order.status.code === "delivered" ? "bg-emerald-100 text-emerald-800" :
                        order.status.code === "cancelled" ? "bg-red-100 text-red-800" :
                        "bg-teal-100 text-teal-800"
                      }`}>
                        {getCustomerOrderStatusLabel(order.status.code) ?? order.status.nameAr}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* تفاصيل الطلب */}
          <section className="min-w-0">
            {selectedOrder ? (
              <article className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
                
                {/* رأس الكارت - الحالة الحالية */}
                <div className="bg-gradient-to-l from-teal-900 to-teal-700 p-5 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="whitespace-nowrap text-sm font-semibold text-teal-100">
                        رقم الطلب:{" "}
                        <span dir="ltr" className="inline-block">
                          {formatCustomerOrderNumber(selectedOrder.orderNumber)}
                        </span>
                      </p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs text-teal-200">الحالة الحالية</p>
                      <p className="font-extrabold text-lg mt-0.5">{selectedStatusLabel}</p>
                    </div>
                  </div>
                </div>

                {/* شريط التقدم */}
                <div className="px-5 pt-5">
                  <div className="h-2.5 w-full bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-500 rounded-full transition-all duration-500"
                      style={{ width: `${progressPercentage}%` }}
                    />
                  </div>
                  <div className="flex justify-between mt-2 text-[10px] font-bold text-gray-400">
                    {CUSTOMER_ORDER_STATUS_STEPS.map((step) => (
                      <span key={step.code} className="text-center">
                        {step.label}
                      </span>
                    ))}
                  </div>
                </div>

                {/* تفاصيل بسيطة */}
                <div className="p-5 space-y-3">
                  {canCancelCustomerOrder(selectedOrder.status.code) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelError("");
                        setIsCancelDialogOpen(true);
                      }}
                      disabled={isCancellingOrder}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-500 py-2.5 text-sm font-bold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span aria-hidden="true">×</span>
                      إلغاء الطلب
                    </button>
                  )}
                  
                  {/* الاستلام والتسليم */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-teal-50 p-3 text-center">
                      <p className="text-xs font-bold text-teal-800 mb-1">📍 من</p>
                      <p className="text-sm font-bold text-gray-800">{selectedOrder.pickupAreaName || "GPS"}</p>
                      <p className="text-[10px] text-gray-500">{selectedOrder.pickupGovernorateName}</p>
                    </div>
                    <div className="rounded-xl bg-orange-50 p-3 text-center">
                      <p className="text-xs font-bold text-orange-800 mb-1">🏁 إلى</p>
                      <p className="text-sm font-bold text-gray-800">{selectedOrder.dropoffAreaName || "GPS"}</p>
                      <p className="text-[10px] text-gray-500">{selectedOrder.dropoffGovernorateName}</p>
                    </div>
                  </div>

                  {/* رسائل حسب الحالة */}
                  {statusMessage ? (
                    <div
                      role="status"
                      className={`rounded-xl p-3 text-center text-sm ${statusMessage.className}`}
                    >
                      {statusMessage.text}
                    </div>
                  ) : null}

                  {/* بيانات المندوب */}
                  {selectedOrder.courier && (
                    <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3">
                      <p className="text-xs font-bold text-teal-800 mb-1">المندوب</p>
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-bold text-gray-800">{selectedOrder.courier.fullName}</p>
                        {selectedOrder.courier.phone && (
                          <a href={`tel:${selectedOrder.courier.phone}`} className="text-sm font-bold text-teal-700 underline">
                            {selectedOrder.courier.phone}
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {/* التقييم */}
                  {selectedOrder.status.code === "delivered" && !selectedOrder.rating && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <h3 className="font-extrabold text-sm text-gray-900 mb-2">⭐ قيّم تجربتك</h3>
                      <form onSubmit={submitRating} className="space-y-3">
                        <div className="flex justify-center gap-2" dir="ltr">
                          {[1, 2, 3, 4, 5].map((stars) => (
                            <button
                              key={stars}
                              type="button"
                              aria-label={`${stars} من 5 نجوم`}
                              onClick={() => setSelectedStars(stars)}
                              className={`text-2xl transition ${
                                selectedStars >= stars ? "text-amber-500" : "text-gray-300"
                              }`}
                            >
                              ★
                            </button>
                          ))}
                        </div>
                        <textarea
                          value={ratingComment}
                          onChange={(event) => setRatingComment(event.target.value)}
                          maxLength={1000}
                          rows={2}
                          className="w-full rounded-lg border border-gray-300 p-2 text-sm"
                          placeholder="شاركنا رأيك (اختياري)"
                        />
                        {ratingError && <p className="text-xs font-bold text-red-600">{ratingError}</p>}
                        {ratingMessage && <p className="text-xs font-bold text-emerald-700">{ratingMessage}</p>}
                        <button
                          type="submit"
                          disabled={isSubmittingRating || selectedStars === 0}
                          className="w-full rounded-lg bg-amber-500 py-2 text-sm font-bold text-white disabled:opacity-50"
                        >
                          {isSubmittingRating ? "جارٍ الإرسال..." : "إرسال التقييم"}
                        </button>
                      </form>
                    </div>
                  )}

                  {selectedOrder.rating && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center">
                      <p className="text-xs font-bold text-emerald-800 mb-1">تقييمك</p>
                      <p className="text-lg text-amber-500">
                        {"★".repeat(selectedOrder.rating.stars || 0)}{"☆".repeat(5 - (selectedOrder.rating.stars || 0))}
                      </p>
                      {selectedOrder.rating.comment && <p className="text-xs text-gray-600 mt-1">{selectedOrder.rating.comment}</p>}
                    </div>
                  )}

                </div>
              </article>
            ) : (
              <div className="text-center py-12 text-gray-500">اختر طلباً من القائمة لعرض تفاصيله</div>
            )}
          </section>
        </div>
        {isCancelDialogOpen && selectedOrder && canCancelCustomerOrder(selectedOrder.status.code) && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="cancel-order-title"
              className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-xl"
              dir="rtl"
            >
              <h2 id="cancel-order-title" className="text-lg font-extrabold text-slate-900">
                تأكيد إلغاء الطلب
              </h2>
              <p className="mt-3 text-sm text-slate-600">هل أنت متأكد من إلغاء الطلب؟</p>
              {cancelError && (
                <p role="alert" className="mt-3 text-sm font-bold text-red-600">
                  {cancelError}
                </p>
              )}
              <div className="mt-5 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsCancelDialogOpen(false)}
                  disabled={isCancellingOrder}
                  className="flex-1 rounded-lg bg-gray-200 py-2.5 text-sm font-bold text-gray-800 transition hover:bg-gray-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  onClick={() => void cancelSelectedOrder()}
                  disabled={isCancellingOrder}
                  className="flex-1 rounded-lg bg-red-500 py-2.5 text-sm font-bold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isCancellingOrder ? "جارٍ الإلغاء..." : "تأكيد الإلغاء"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}