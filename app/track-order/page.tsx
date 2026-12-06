"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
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
  const showCreatedMessage =
    createdOrderNumber !== "" &&
    selectedOrder?.orderNumber === createdOrderNumber;
  const showNotificationWarning =
    showCreatedMessage && searchParams.get("notificationWarning") === "1";

  function selectOrder(orderNumber: string) {
    setRatingError("");
    setRatingMessage("");
    setSelectedStars(0);
    setRatingComment("");
    router.push(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`, { scroll: false });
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

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#effbfa] to-white px-4 py-8 text-slate-800 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-6xl">
        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg sm:p-8">
          <p className="text-sm font-bold text-teal-100">فالسكة · طلباتك</p>
          <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">متابعة طلباتك</h1>
          <p className="mt-3 leading-7 text-teal-50">
            تتحدث حالة الطلب تلقائيًا كل 15 ثانية. يمكنك فتح أي طلب سابق لمراجعة تفاصيله وتقييمه بعد التوصيل.
          </p>
        </header>

        {showCreatedMessage ? (
          <section role="status" className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
            <h2 className="font-extrabold">تم استلام طلبك بنجاح</h2>
            <p className="mt-1 text-sm">
              رقم الطلب: <strong dir="ltr">{selectedOrder.orderNumber}</strong>
            </p>
            <p className="mt-1 text-sm">تاريخ ووقت الإنشاء: {formatDate(selectedOrder.createdAt)}</p>
          </section>
        ) : null}
        {showNotificationWarning ? (
          <p role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            تم إنشاء الطلب بنجاح، لكن تعذر تهيئة الإشعار الفوري. ستظل حالة الطلب متاحة هنا وتتحدث تلقائيًا.
          </p>
        ) : null}

        {loadError ? (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {loadError}
          </p>
        ) : null}

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <section className="rounded-2xl border border-teal-100 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold text-teal-950">طلباتي</h2>
              <Link
                href="/create-order"
                className="inline-flex min-h-11 items-center rounded-xl bg-orange-500 px-4 text-sm font-bold text-white transition hover:bg-orange-600"
              >
                طلب جديد
              </Link>
            </div>

            {isLoading ? (
              <p className="py-8 text-center text-sm text-slate-500">جارٍ تحميل الطلبات...</p>
            ) : orders.length === 0 && loadError ? null : orders.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-slate-600">لا توجد طلبات مسجلة على حسابك حتى الآن.</p>
                <Link href="/create-order" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-teal-700 px-5 font-bold text-white">
                  إنشاء طلب
                </Link>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {orders.map((order) => (
                  <li key={order.orderNumber}>
                    <button
                      type="button"
                      onClick={() => selectOrder(order.orderNumber)}
                      aria-current={order.orderNumber === selectedOrderNumber ? "true" : undefined}
                      className={`w-full rounded-xl border p-4 text-right transition ${
                        order.orderNumber === selectedOrderNumber
                          ? "border-teal-600 bg-teal-50"
                          : "border-slate-200 bg-white hover:border-teal-300"
                      }`}
                    >
                      <span className="block font-bold text-slate-900" dir="ltr">{order.orderNumber}</span>
                      <span className="mt-1 block text-xs text-slate-500">{formatDate(order.createdAt)}</span>
                      <span className="mt-2 inline-flex rounded-full bg-white px-3 py-1 text-xs font-bold text-teal-900">
                        {getCustomerOrderStatusLabel(order.status.code) ?? order.status.nameAr}
                      </span>
                      {order.status.code === "delivered" ? (
                        <span className="mr-2 inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                          تم التوصيل
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="min-w-0">
            {!isLoading && !selectedOrder && orders.length > 0 ? (
              <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
                لم نعثر على هذا الطلب ضمن طلبات حسابك.
              </div>
            ) : null}

            {selectedOrder ? (
              <article className="rounded-2xl border border-teal-100 bg-white p-4 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-500">رقم الطلب</p>
                    <h2 className="mt-1 text-xl font-extrabold text-teal-950" dir="ltr">
                      {selectedOrder.orderNumber}
                    </h2>
                  </div>
                  <div className="text-sm text-slate-600">
                    <p className="font-semibold">تاريخ الإنشاء</p>
                    <p className="mt-1">{formatDate(selectedOrder.createdAt)}</p>
                  </div>
                </div>

                {selectedStageIndex < 0 ? (
                  <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900">
                    الحالة الحالية: {selectedStatusLabel}
                  </p>
                ) : (
                  <ol className="mt-5 space-y-3">
                    {CUSTOMER_ORDER_STATUS_STEPS.map((step, index) => {
                      const completed = index < selectedStageIndex;
                      const current = index === selectedStageIndex;
                      const historyEntry = selectedOrder.history.find(
                        (entry) => getCustomerOrderStageIndex(entry.status.code) === index,
                      );
                      return (
                        <li key={step.code} className="flex gap-3">
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
                              completed
                                ? "bg-emerald-600 text-white"
                                : current
                                  ? "bg-orange-500 text-white ring-4 ring-orange-100"
                                  : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {completed ? "✓" : index + 1}
                          </span>
                          <div className="min-w-0 flex-1 border-b border-slate-100 pb-3">
                            <p className={`font-bold ${current ? "text-orange-800" : completed ? "text-emerald-800" : "text-slate-500"}`}>
                              {step.label}
                              {current ? <span className="mr-2 text-xs">(الحالة الحالية)</span> : null}
                            </p>
                            {historyEntry ? (
                              <p className="mt-1 text-xs text-slate-500">{formatDate(historyEntry.createdAt)}</p>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <h3 className="font-bold text-slate-900">مكان الاستلام</h3>
                    <p className="mt-2 text-sm text-slate-700">
                      {selectedOrder.pickupAreaName ?? (selectedOrder.pickupSource === "gps" ? "موقع محدد عبر GPS" : "غير محدد")}
                      {" · "}{selectedOrder.pickupGovernorateName}
                    </p>
                    {selectedOrder.pickupAddress ? <p className="mt-1 text-sm text-slate-600">{selectedOrder.pickupAddress}</p> : null}
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <h3 className="font-bold text-slate-900">مكان التسليم</h3>
                    <p className="mt-2 text-sm text-slate-700">
                      {selectedOrder.dropoffAreaName ?? (selectedOrder.dropoffSource === "gps" ? "موقع محدد عبر GPS" : "غير محدد")}
                      {" · "}{selectedOrder.dropoffGovernorateName}
                    </p>
                    {selectedOrder.dropoffAddress ? <p className="mt-1 text-sm text-slate-600">{selectedOrder.dropoffAddress}</p> : null}
                  </div>
                </div>

                {selectedOrder.details ? (
                  <div className="mt-3 rounded-xl bg-slate-50 p-4">
                    <h3 className="font-bold text-slate-900">تفاصيل إضافية</h3>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{selectedOrder.details}</p>
                  </div>
                ) : null}

                {selectedOrder.courier ? (
                  <section className="mt-4 rounded-xl border border-teal-100 bg-teal-50 p-4">
                    <h3 className="font-bold text-teal-950">بيانات مندوب الشحن</h3>
                    <p className="mt-2 text-sm text-teal-900">{selectedOrder.courier.fullName}</p>
                    {selectedOrder.courier.phone ? (
                      <a className="mt-1 inline-block text-sm font-bold text-teal-800 underline" href={`tel:${selectedOrder.courier.phone}`}>
                        {selectedOrder.courier.phone}
                      </a>
                    ) : null}
                  </section>
                ) : null}

                {["received", "waiting_courier"].includes(selectedOrder.status.code) ? (
                  <p className="mt-4 rounded-xl bg-orange-50 p-4 text-sm leading-6 text-orange-950">
                    سيتواصل مندوب الشحن هاتفيًا خلال دقائق بعد استلام الطلب. لا يسجل التطبيق إجراء المكالمة، لذلك لا يمكن تأكيد حدوثها من هذه الصفحة.
                  </p>
                ) : null}

                {selectedOrder.rating ? (
                  <section className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <h3 className="font-bold text-emerald-950">تقييمك للطلب</h3>
                    {selectedOrder.rating.stars !== null &&
                    Number.isInteger(selectedOrder.rating.stars) &&
                    selectedOrder.rating.stars >= 1 &&
                    selectedOrder.rating.stars <= 5 ? (
                      <p className="mt-2 text-xl tracking-wide text-amber-500" aria-label={`${selectedOrder.rating.stars} من 5 نجوم`}>
                        {"★".repeat(selectedOrder.rating.stars)}{"☆".repeat(5 - selectedOrder.rating.stars)}
                      </p>
                    ) : null}
                    {selectedOrder.rating.comment ? (
                      <p className="mt-2 text-sm leading-6 text-emerald-900">{selectedOrder.rating.comment}</p>
                    ) : null}
                    {ratingMessage ? (
                      <p role="status" className="mt-2 text-sm font-semibold text-emerald-800">
                        {ratingMessage}
                      </p>
                    ) : null}
                    <p className="mt-2 text-xs text-emerald-800">أُرسل في {formatDate(selectedOrder.rating.createdAt)}</p>
                  </section>
                ) : canSubmitOrderRating(selectedOrder.status.code, false) ? (
                  <section className="mt-5 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                    <h3 className="font-extrabold text-slate-900">قيّم تجربتك</h3>
                    <form onSubmit={submitRating} className="mt-3 space-y-4">
                      <fieldset>
                        <legend className="text-sm font-semibold text-slate-700">اختر عدد النجوم</legend>
                        <div className="mt-2 flex flex-wrap gap-2" dir="ltr">
                          {[1, 2, 3, 4, 5].map((stars) => (
                            <button
                              key={stars}
                              type="button"
                              aria-label={`${stars} من 5 نجوم`}
                              aria-pressed={selectedStars === stars}
                              onClick={() => setSelectedStars(stars)}
                              className={`min-h-12 min-w-12 rounded-xl text-2xl transition ${
                                selectedStars >= stars ? "text-amber-500" : "text-slate-300"
                              }`}
                            >
                              ★
                            </button>
                          ))}
                        </div>
                      </fieldset>
                      <label className="block text-sm font-semibold text-slate-700">
                        تعليق اختياري
                        <textarea
                          value={ratingComment}
                          onChange={(event) => setRatingComment(event.target.value)}
                          maxLength={1000}
                          rows={3}
                          className="mt-1 min-h-24 w-full rounded-xl border border-slate-300 p-3 font-normal"
                          placeholder="شاركنا رأيك في تجربة التوصيل"
                        />
                      </label>
                      {ratingError ? <p role="alert" className="text-sm font-semibold text-red-700">{ratingError}</p> : null}
                      {ratingMessage ? <p role="status" className="text-sm font-semibold text-emerald-800">{ratingMessage}</p> : null}
                      <button
                        type="submit"
                        disabled={isSubmittingRating || selectedStars === 0}
                        className="min-h-12 w-full rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 px-5 font-bold text-white shadow-sm transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                      >
                        {isSubmittingRating ? "جارٍ إرسال التقييم..." : "إرسال التقييم"}
                      </button>
                    </form>
                  </section>
                ) : null}
              </article>
            ) : null}
          </section>
        </div>
      </div>
    </main>
  );
}
