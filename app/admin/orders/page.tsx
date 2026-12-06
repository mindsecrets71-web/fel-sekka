import { Suspense } from "react";
import Link from "next/link";
import { getCurrentAdmin } from "@/lib/admin-auth";
import AdminOrderManager from "./order-manager";

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 p-8 text-center text-slate-700">
          جارٍ التحقق من صلاحيات الإدارة...
        </main>
      }
    >
      <AdminOrdersContent />
    </Suspense>
  );
}

async function AdminOrdersContent() {
  const admin = await getCurrentAdmin();

  if (!admin) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12" dir="rtl">
        <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">إدارة الطلبات</h1>
          <p className="mt-4 leading-7 text-slate-600">
            تتطلب هذه الصفحة تسجيل الدخول بحساب Google مفعّل في سجل المشرفين.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-teal-700 px-6 font-bold text-white transition hover:bg-teal-800"
          >
            تسجيل الدخول
          </Link>
        </section>
      </main>
    );
  }

  return <AdminOrderManager />;
}
