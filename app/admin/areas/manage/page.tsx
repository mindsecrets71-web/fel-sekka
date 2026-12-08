import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { listManagedSuezAreas } from "@/lib/admin-area-management";
import AreaManager from "../area-manager";

export default function ManageAreasPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-slate-50 p-8 text-center text-slate-700">جارٍ التحقق من الصلاحيات...</main>}>
      <ManageAreasContent />
    </Suspense>
  );
}

async function ManageAreasContent() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  const areas = await listManagedSuezAreas();
  if (!areas) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12" dir="rtl">
        <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">إدارة المناطق</h1>
          <p className="mt-4 leading-7 text-slate-600">محافظة السويس غير مهيأة في قاعدة البيانات.</p>
        </section>
      </main>
    );
  }
  return <AreaManager initialAreas={areas} />;
}
