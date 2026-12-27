import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";

const sections = [
  { href: "/admin/analytics", title: "الإحصائيات", description: "متابعة الطلبات والإيرادات ونشاط العملاء والمحلات." },
  { href: "/admin/orders", title: "إدارة الطلبات", description: "عرض الطلبات ومتابعة حالتها وتفاصيل مواقعها." },
  { href: "/admin/tracking", title: "تتبع الطلبات", description: "متابعة آخر تحديثات الطلبات ومراجعة خطها الزمني." },
  { href: "/admin/couriers", title: "إدارة المندوبين", description: "إنشاء حسابات المندوبين ومتابعة نشاطهم وإدارة كلمات المرور." },
  { href: "/admin/merchants", title: "إدارة المحلات", description: "إضافة المحلات وإنشاء روابط إرسال الطلبات ومتابعتها." },
  { href: "/admin/fares", title: "أسعار المشاوير", description: "إدارة الأسعار المعتمدة لكل زوج مناطق." },
  { href: "/admin/areas/manage", title: "إدارة المناطق", description: "إضافة المناطق وتعديلها أو تعطيلها وإدارة أسعارها المرجعية." },
  { href: "/admin/feedback", title: "الشكاوى والمقترحات", description: "متابعة رسائل العملاء والرد عليها." },
];

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-slate-50 p-8 text-center">جارٍ التحقق من صلاحيات الإدارة...</main>}>
      <AdminDashboardContent />
    </Suspense>
  );
}

async function AdminDashboardContent() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-5xl">
        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-7 text-white shadow-lg">
          <p className="text-sm font-semibold text-teal-100">في السكة · لوحة الإدارة</p>
          <h1 className="mt-2 text-3xl font-extrabold">إدارة الخدمة</h1>
          <p className="mt-3 leading-7 text-teal-50">اختر القسم المطلوب. كل صفحات الإدارة وواجهاتها محمية بالتحقق من حساب المشرف على الخادم.</p>
        </header>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {sections.map((section) => (
            <Link key={section.href} href={section.href} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-teal-400 hover:shadow-md">
              <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
              <p className="mt-2 leading-7 text-slate-600">{section.description}</p>
              <span className="mt-4 inline-block font-bold text-teal-800">فتح القسم ←</span>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
