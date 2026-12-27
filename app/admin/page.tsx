import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  BarChart3,
  ChevronLeft,
  MapPin,
  MessageSquareText,
  Store,
  Tags,
  Truck,
} from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";

const sections = [
  {
    href: "/admin/analytics",
    title: "الإحصائيات",
    description: "الطلبات والإيرادات ونشاط الخدمة",
    Icon: BarChart3,
    iconStyle: "bg-indigo-50 text-indigo-700",
  },
  {
    href: "/admin/tracking",
    title: "تتبع الطلبات",
    description: "آخر التحديثات والخط الزمني",
    Icon: MapPin,
    iconStyle: "bg-teal-50 text-teal-700",
  },
  {
    href: "/admin/couriers",
    title: "إدارة المندوبين",
    description: "الحسابات والتوفر والنشاط",
    Icon: Truck,
    iconStyle: "bg-sky-50 text-sky-700",
  },
  {
    href: "/admin/merchants",
    title: "إدارة المحلات",
    description: "المتاجر وروابط إرسال الطلبات",
    Icon: Store,
    iconStyle: "bg-amber-50 text-amber-700",
  },
  {
    href: "/admin/fares",
    title: "أسعار المشاوير",
    description: "الأسعار المعتمدة بين المناطق",
    Icon: Tags,
    iconStyle: "bg-emerald-50 text-emerald-700",
  },
  {
    href: "/admin/feedback",
    title: "الشكاوى والمقترحات",
    description: "رسائل العملاء وردود الإدارة",
    Icon: MessageSquareText,
    iconStyle: "bg-violet-50 text-violet-700",
  },
];

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 p-4 text-center text-sm text-slate-600">
          جارٍ التحقق من صلاحيات الإدارة...
        </main>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}

async function AdminDashboardContent() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-6 pt-4 sm:px-6 sm:pt-6" dir="rtl">
      <div className="mx-auto max-w-6xl">
        <header className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <h1 className="shrink-0 text-base font-extrabold text-slate-950 sm:text-lg">
            لوحة الإدارة
          </h1>
          <p className="min-w-0 truncate text-xs font-semibold text-slate-500 sm:text-sm">
            <span dir="ltr" className="inline-block max-w-[55vw] truncate align-bottom sm:max-w-none">
              {admin.email}
            </span>
            <span className="ms-2 text-teal-800">مشرف</span>
          </p>
        </header>

        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {sections.map(({ href, title, description, Icon, iconStyle }) => (
            <Link
              key={href}
              href={href}
              className="grid min-h-[76px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm transition duration-150 hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md active:scale-[0.99] active:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}>
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-extrabold text-slate-900">
                  {title}
                </span>
                <span className="mt-1 block truncate text-xs text-slate-500">
                  {description}
                </span>
              </span>
              <ChevronLeft aria-hidden="true" className="h-4 w-4 text-slate-400" />
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
