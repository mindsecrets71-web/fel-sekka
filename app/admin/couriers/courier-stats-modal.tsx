"use client";

import { useEffect, useState } from "react";
import { CalendarDays, LoaderCircle, Star, X } from "lucide-react";

type DailyCompleted = { date: string; completed: number };
type CourierStats = {
  days: number;
  assignedTotal: number;
  completed: number;
  failed: number;
  pending: number;
  successRatePercent: number;
  averageDeliveryMinutes: number | null;
  customerUnreachable: number;
  customerUnreachableRatePercent: number;
  averageRating: number | null;
  ratingCount: number;
  dailyCompleted: DailyCompleted[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parseCourierStats(value: unknown): CourierStats | null {
  if (!isRecord(value) || !Array.isArray(value.dailyCompleted)) return null;
  const days = value.days;
  const assignedTotal = value.assignedTotal;
  const completed = value.completed;
  const failed = value.failed;
  const pending = value.pending;
  const successRatePercent = value.successRatePercent;
  const customerUnreachable = value.customerUnreachable;
  const customerUnreachableRatePercent = value.customerUnreachableRatePercent;
  const averageDeliveryMinutes = value.averageDeliveryMinutes;
  const averageRating = value.averageRating;
  const ratingCount = value.ratingCount;
  if (
    !isFiniteNumber(days) ||
    !Number.isInteger(days) ||
    !isFiniteNumber(assignedTotal) ||
    !Number.isInteger(assignedTotal) ||
    !isFiniteNumber(completed) ||
    !Number.isInteger(completed) ||
    !isFiniteNumber(failed) ||
    !Number.isInteger(failed) ||
    !isFiniteNumber(pending) ||
    !Number.isInteger(pending) ||
    !isFiniteNumber(successRatePercent) ||
    !isFiniteNumber(customerUnreachable) ||
    !Number.isInteger(customerUnreachable) ||
    !isFiniteNumber(customerUnreachableRatePercent) ||
    !(isFiniteNumber(averageDeliveryMinutes) || averageDeliveryMinutes === null) ||
    !(isFiniteNumber(averageRating) || averageRating === null) ||
    !isFiniteNumber(ratingCount) ||
    !Number.isInteger(ratingCount)
  ) {
    return null;
  }

  const dailyCompleted: DailyCompleted[] = [];
  for (const item of value.dailyCompleted) {
    if (
      !isRecord(item) ||
      typeof item.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(item.date) ||
      typeof item.completed !== "number" ||
      !Number.isInteger(item.completed)
    ) {
      return null;
    }
    dailyCompleted.push({ date: item.date, completed: item.completed });
  }

  return {
    days,
    assignedTotal,
    completed,
    failed,
    pending,
    successRatePercent,
    averageDeliveryMinutes,
    customerUnreachable,
    customerUnreachableRatePercent,
    averageRating,
    ratingCount,
    dailyCompleted,
  };
}

async function readError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  return isRecord(body) && typeof body.error === "string" ? body.error : fallback;
}

function formatDay(date: string) {
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Cairo",
  }).format(new Date(`${date}T12:00:00Z`));
}

function formatMetric(value: number) {
  return value.toLocaleString("ar-EG", { maximumFractionDigits: 1 });
}

export default function CourierStatsModal({
  courierId,
  courierName,
  username,
  onClose,
}: {
  courierId: string;
  courierName: string;
  username: string;
  onClose: () => void;
}) {
  const [stats, setStats] = useState<CourierStats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    async function loadStats() {
      try {
        const response = await fetch(
          `/api/admin/couriers/${encodeURIComponent(courierId)}/stats?days=30`,
          { cache: "no-store" },
        );
        if (!response.ok) {
          throw new Error(await readError(response, "تعذر تحميل إحصائيات المندوب."));
        }
        const payload = parseCourierStats(await response.json());
        if (!payload) throw new Error("استجابة إحصائيات المندوب غير صالحة.");
        if (isCurrent) setStats(payload);
      } catch (loadError) {
        if (isCurrent) {
          setError(loadError instanceof Error ? loadError.message : "تعذر تحميل الإحصائيات.");
        }
      }
    }
    void loadStats();
    return () => {
      isCurrent = false;
    };
  }, [courierId]);

  const metrics = stats
    ? [
        { label: "إجمالي مرات الإسناد", value: formatMetric(stats.assignedTotal), tone: "text-slate-900" },
        { label: "طلبات مكتملة", value: formatMetric(stats.completed), tone: "text-emerald-800" },
        { label: "طلبات فاشلة", value: formatMetric(stats.failed), tone: "text-red-700" },
        { label: "طلبات معلقة", value: formatMetric(stats.pending), tone: "text-amber-700" },
        {
          label: "نسبة النجاح",
          value: `${formatMetric(stats.successRatePercent)}٪`,
          tone: "text-teal-800",
          hint: "من إجمالي مرات الإسناد خلال الفترة",
        },
        {
          label: "متوسط وقت التوصيل",
          value: stats.averageDeliveryMinutes === null
            ? "لا توجد بيانات"
            : `${formatMetric(stats.averageDeliveryMinutes)} دقيقة`,
          tone: "text-slate-900",
        },
        {
          label: "العميل لا يرد",
          value: `${formatMetric(stats.customerUnreachable)} (${formatMetric(stats.customerUnreachableRatePercent)}٪)`,
          tone: "text-amber-800",
          hint: "النسبة من إجمالي مرات الإسناد",
        },
        {
          label: "متوسط التقييم",
          value: stats.averageRating === null
            ? "لا توجد تقييمات"
            : `${formatMetric(stats.averageRating)} / 5`,
          tone: "text-amber-700",
          icon: true,
        },
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="courier-stats-title"
    >
      <section className="my-auto max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-slate-50 shadow-2xl">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 rounded-t-3xl bg-gradient-to-l from-teal-950 to-teal-700 p-5 text-white sm:p-7">
          <div>
            <p className="text-sm font-bold text-teal-100">إحصائيات آخر 30 يومًا · توقيت القاهرة</p>
            <h2 id="courier-stats-title" className="mt-1 text-2xl font-black">
              {courierName}
            </h2>
            <p className="mt-1 text-sm text-teal-100" dir="ltr">@{username}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الإحصائيات"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 transition hover:bg-white/20"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </header>

        <div className="p-4 sm:p-7">
          {error ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
              {error}
            </p>
          ) : !stats ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-white p-12 text-slate-500">
              <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin text-teal-700" />
              جارٍ تحميل الإحصائيات...
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {metrics.map((metric) => (
                  <article key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold text-slate-500">{metric.label}</p>
                    <p className={`mt-2 flex items-center gap-1 text-xl font-black ${metric.tone}`}>
                      {metric.icon ? <Star aria-hidden="true" className="h-4 w-4 fill-current" /> : null}
                      {metric.value}
                    </p>
                    {"hint" in metric ? (
                      <p className="mt-1 text-xs text-slate-500">{metric.hint}</p>
                    ) : null}
                    {metric.icon ? (
                      <p className="mt-1 text-xs text-slate-500">
                        {formatMetric(stats.ratingCount)} تقييم
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>

              <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-4 sm:px-5">
                  <CalendarDays aria-hidden="true" className="h-5 w-5 text-teal-700" />
                  <div>
                    <h3 className="font-extrabold text-slate-900">التوصيلات اليومية</h3>
                    <p className="mt-0.5 text-xs text-slate-500">عدد الطلبات المكتملة حسب اليوم في توقيت القاهرة.</p>
                  </div>
                </div>
                {stats.dailyCompleted.length ? (
                  <div className="max-h-72 overflow-y-auto">
                    <table className="w-full text-right text-sm">
                      <thead className="sticky top-0 bg-slate-50 text-xs font-bold text-slate-500">
                        <tr>
                          <th className="px-4 py-3 sm:px-5">اليوم</th>
                          <th className="px-4 py-3 text-left sm:px-5">الطلبات المكتملة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...stats.dailyCompleted].reverse().map((day) => (
                          <tr key={day.date}>
                            <td className="px-4 py-3 font-semibold text-slate-700 sm:px-5">
                              {formatDay(day.date)}
                            </td>
                            <td className="px-4 py-3 text-left font-extrabold text-emerald-800 sm:px-5">
                              {formatMetric(day.completed)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="p-6 text-center text-sm text-slate-500">
                    لا توجد توصيلات مسجلة خلال هذه الفترة.
                  </p>
                )}
              </section>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
