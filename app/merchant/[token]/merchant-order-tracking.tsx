"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Circle, LoaderCircle, Store } from "lucide-react";
import { getMerchantOrderTrackingPhase } from "@/lib/merchant-order-tracking";

const POLL_INTERVAL_MS = 20_000;

const steps = [
  "طلب جديد",
  "المندوب في طريقه للمحل لاستلام الطلب",
  "جاري توصيل الطلب للعميل",
  "تم التوصيل",
];

type TrackingData = {
  merchantName: string;
  order: {
    orderNumber: string;
    createdAt: string;
    updatedAt: string;
    status: { code: string; nameAr: string };
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseTrackingData(value: unknown): TrackingData {
  if (
    !isRecord(value) ||
    typeof value.merchantName !== "string" ||
    !isRecord(value.order) ||
    typeof value.order.orderNumber !== "string" ||
    typeof value.order.createdAt !== "string" ||
    typeof value.order.updatedAt !== "string" ||
    !isRecord(value.order.status) ||
    typeof value.order.status.code !== "string" ||
    typeof value.order.status.nameAr !== "string"
  ) {
    throw new Error("استجابة تتبع الطلب غير صالحة.");
  }

  return {
    merchantName: value.merchantName,
    order: {
      orderNumber: value.order.orderNumber,
      createdAt: value.order.createdAt,
      updatedAt: value.order.updatedAt,
      status: {
        code: value.order.status.code,
        nameAr: value.order.status.nameAr,
      },
    },
  };
}

async function readError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  return isRecord(body) && typeof body.error === "string"
    ? body.error
    : "تعذر تحميل حالة الطلب.";
}

export default function MerchantOrderTracking({
  token,
  orderNumber,
}: {
  token: string;
  orderNumber: string;
}) {
  const [data, setData] = useState<TrackingData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let shouldPoll = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    async function loadTracking() {
      controller = new AbortController();
      try {
        const response = await fetch(
          `/api/merchant/${encodeURIComponent(token)}/orders/${encodeURIComponent(orderNumber)}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!response.ok) {
          const message = await readError(response);
          if (response.status === 404) shouldPoll = false;
          throw new Error(message);
        }
        const trackingData = parseTrackingData(await response.json());
        if (active) {
          setData(trackingData);
          setError(null);
        }
      } catch (loadError) {
        if (active && !controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "تعذر تحميل حالة الطلب.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
          if (shouldPoll) {
            timer = window.setTimeout(
              () => void loadTracking(),
              POLL_INTERVAL_MS,
            );
          }
        }
      }
    }

    void loadTracking();
    return () => {
      active = false;
      controller?.abort();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [orderNumber, token]);

  const phase = data
    ? getMerchantOrderTrackingPhase(data.order.status.code)
    : "new";
  const currentStep =
    phase === "delivered"
      ? 3
      : phase === "picked_up" || phase === "not_delivered"
        ? 2
        : phase === "assigned"
          ? 1
          : 0;
  const isUnsuccessful =
    phase === "not_delivered" || phase === "cancelled";

  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 px-4 py-8 text-gray-900 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <Link
          href={`/merchant/${encodeURIComponent(token)}`}
          className="mb-5 inline-flex min-h-10 items-center gap-2 text-sm font-bold text-teal-800 hover:text-teal-950"
        >
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
          بوابة المحل
        </Link>

        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold">
            <Store aria-hidden="true" className="h-4 w-4" />
            {data?.merchantName ?? "بوابة المحلات"}
          </div>
          <h1 className="mt-4 text-2xl font-black sm:text-3xl">متابعة الطلب</h1>
          <p className="mt-2 text-sm text-teal-50">رقم الطلب</p>
          <p className="mt-1 text-xl font-extrabold" dir="ltr">
            {orderNumber}
          </p>
          <p className="mt-3 text-xs text-teal-100">
            يتم تحديث الحالة تلقائيًا كل 20 ثانية
          </p>
        </header>

        {error && (
          <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
            {error}
          </p>
        )}

        {isUnsuccessful && data && (
          <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900">
            {phase === "cancelled"
              ? "تم إلغاء الطلب."
              : `لم يتم التوصيل: ${data.order.status.nameAr}`}
          </p>
        )}

        <section
          aria-label="مراحل الطلب"
          className="mt-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7"
        >
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm font-bold text-teal-800">
              <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
              جارٍ تحميل حالة الطلب...
            </div>
          ) : !data ? (
            <p className="py-8 text-center text-sm text-gray-500">
              لا يمكن عرض مراحل الطلب بدون بياناته.
            </p>
          ) : (
            <ol className="space-y-5">
              {steps.map((label, index) => {
                const isComplete = index <= currentStep && phase !== "cancelled";
                const isCurrent = index === currentStep && !isUnsuccessful;
                return (
                  <li key={label} className="flex items-start gap-3">
                    {isComplete ? (
                      <CheckCircle2
                        aria-hidden="true"
                        className={`mt-0.5 h-6 w-6 shrink-0 ${isCurrent ? "text-teal-700" : "text-emerald-600"}`}
                      />
                    ) : (
                      <Circle aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-gray-300" />
                    )}
                    <span
                      className={`text-sm leading-6 sm:text-base ${
                        isCurrent
                          ? "font-extrabold text-teal-900"
                          : isComplete
                            ? "font-bold text-gray-700"
                            : "font-medium text-gray-400"
                      }`}
                    >
                      {label}
                      {isCurrent && (
                        <span className="mr-2 inline-flex rounded-full bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800">
                          الحالة الحالية
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {data && (
          <p className="mt-3 text-center text-xs text-gray-500">
            آخر تحديث:{" "}
            {new Intl.DateTimeFormat("ar-EG", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(data.order.updatedAt))}
          </p>
        )}
      </div>
    </main>
  );
}
