import { Suspense } from "react";
import Link from "next/link";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { listAdminAreas } from "@/lib/admin-areas";
import AreaCoordinatesManager from "./area-coordinates-manager";

export default function AdminAreasPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 px-4 py-12">
          <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="font-semibold text-slate-700">جارٍ التحقق من الصلاحيات وتحميل المناطق...</p>
          </section>
        </main>
      }
    >
      <AdminAreasContent />
    </Suspense>
  );
}

async function AdminAreasContent() {
  const admin = await getCurrentAdmin();

  if (!admin) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12">
        <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">إدارة إحداثيات المناطق</h1>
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

  const initialData = await listAdminAreas();
  return (
    <AreaCoordinatesManager
      initialAreas={initialData.areas}
      initialRoutingConfigured={initialData.routingConfigured}
    />
  );
}
