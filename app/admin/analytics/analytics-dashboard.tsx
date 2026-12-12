"use client";

import {
  Activity,
  CircleDollarSign,
  ClipboardList,
  ShoppingBag,
  Store,
  UserRound,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AdminAnalyticsData } from "@/lib/admin-analytics";

const numberFormatter = new Intl.NumberFormat("ar-EG");
const currencyFormatter = new Intl.NumberFormat("ar-EG", {
  maximumFractionDigits: 2,
});
const pieColors = ["#0f766e", "#f97316"];

function formatDay(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatAxisValue(value: string | number) {
  return numberFormatter.format(Number(value));
}

function StatCard({
  title,
  value,
  icon,
  iconClassName,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  iconClassName: string;
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-500">{title}</p>
          <p className="mt-3 text-2xl font-black text-slate-900">{value}</p>
        </div>
        <span className={`rounded-xl p-3 ${iconClassName}`}>{icon}</span>
      </div>
    </article>
  );
}

export default function AnalyticsDashboard({
  analytics,
}: {
  analytics: AdminAnalyticsData;
}) {
  const { summary, daily } = analytics;
  const orderDistribution = [
    { name: "طلبات العملاء", value: summary.customerOrders },
    { name: "طلبات المحلات", value: summary.merchantOrders },
  ];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:py-10" dir="rtl">
      <div className="mx-auto max-w-7xl">
        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg sm:p-8">
          <p className="text-sm font-semibold text-teal-100">لوحة الإدارة</p>
          <h1 className="mt-2 text-3xl font-black">الإحصائيات والتحليلات</h1>
          <p className="mt-3 text-sm leading-7 text-teal-50">
            نظرة عامة على الطلبات والإيرادات ونشاط العملاء والمحلات.
          </p>
        </header>

        <section
          aria-label="ملخص الإحصائيات"
          className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          <StatCard
            title="إجمالي الطلبات"
            value={numberFormatter.format(summary.totalOrders)}
            icon={<ClipboardList aria-hidden="true" className="h-6 w-6" />}
            iconClassName="bg-teal-50 text-teal-700"
          />
          <StatCard
            title="الطلبات النشطة"
            value={numberFormatter.format(summary.activeOrders)}
            icon={<Activity aria-hidden="true" className="h-6 w-6" />}
            iconClassName="bg-sky-50 text-sky-700"
          />
          <StatCard
            title="إيرادات الطلبات المكتملة"
            value={`${currencyFormatter.format(summary.revenueEgp)} ج.م`}
            icon={<CircleDollarSign aria-hidden="true" className="h-6 w-6" />}
            iconClassName="bg-emerald-50 text-emerald-700"
          />
          <StatCard
            title="طلبات العملاء"
            value={numberFormatter.format(summary.customerOrders)}
            icon={<Users aria-hidden="true" className="h-6 w-6" />}
            iconClassName="bg-indigo-50 text-indigo-700"
          />
          <StatCard
            title="طلبات المحلات"
            value={numberFormatter.format(summary.merchantOrders)}
            icon={<ShoppingBag aria-hidden="true" className="h-6 w-6" />}
            iconClassName="bg-orange-50 text-orange-700"
          />
          <StatCard
            title="المحلات المسجلة"
            value={numberFormatter.format(summary.merchants)}
            icon={<Store aria-hidden="true" className="h-6 w-6" />}
            iconClassName="bg-amber-50 text-amber-700"
          />
          <StatCard
            title="العملاء المسجلون"
            value={numberFormatter.format(summary.customers)}
            icon={<UserRound aria-hidden="true" className="h-6 w-6" />}
            iconClassName="bg-violet-50 text-violet-700"
          />
        </section>

        <section className="mt-6 grid gap-5 lg:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-extrabold text-slate-900">الطلبات خلال آخر 7 أيام</h2>
            <p className="mt-1 text-sm text-slate-500">عدد الطلبات حسب تاريخ إنشائها (UTC).</p>
            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="day" tickFormatter={formatDay} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tickFormatter={formatAxisValue} tickLine={false} axisLine={false} width={48} />
                  <Tooltip
                    labelFormatter={(label) => formatDay(String(label))}
                    formatter={(value) => [numberFormatter.format(Number(value)), "عدد الطلبات"]}
                    contentStyle={{ direction: "rtl", borderRadius: 12, borderColor: "#e2e8f0" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="orderCount"
                    name="الطلبات"
                    stroke="#0f766e"
                    strokeWidth={3}
                    dot={{ r: 4, fill: "#0f766e" }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-extrabold text-slate-900">توزيع الطلبات</h2>
            <p className="mt-1 text-sm text-slate-500">مقارنة الطلبات المباشرة بطلبات المحلات.</p>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={orderDistribution}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={60}
                    outerRadius={96}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {orderDistribution.map((entry, index) => (
                      <Cell key={entry.name} fill={pieColors[index]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => [numberFormatter.format(Number(value)), "عدد الطلبات"]}
                    contentStyle={{ direction: "rtl", borderRadius: 12, borderColor: "#e2e8f0" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
              {orderDistribution.map((entry, index) => (
                <span key={entry.name} className="inline-flex items-center gap-2 text-slate-700">
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: pieColors[index] }} />
                  {entry.name}: {numberFormatter.format(entry.value)}
                </span>
              ))}
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
            <h2 className="text-lg font-extrabold text-slate-900">الإيرادات اليومية</h2>
            <p className="mt-1 text-sm text-slate-500">قيمة الطلبات المكتملة بحسب يوم إتمامها (UTC).</p>
            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="day" tickFormatter={formatDay} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={formatAxisValue} tickLine={false} axisLine={false} width={56} />
                  <Tooltip
                    labelFormatter={(label) => formatDay(String(label))}
                    formatter={(value) => [`${currencyFormatter.format(Number(value))} ج.م`, "الإيرادات"]}
                    contentStyle={{ direction: "rtl", borderRadius: 12, borderColor: "#e2e8f0" }}
                  />
                  <Bar dataKey="revenueEgp" name="الإيرادات" fill="#f97316" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
