import { Suspense } from "react";
import { redirect } from "next/navigation";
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
  if (!admin) redirect("/admin/login");

  const initialData = await listAdminAreas();
  return (
    <AreaCoordinatesManager
      initialAreas={initialData.areas}
      initialRoutingConfigured={initialData.routingConfigured}
    />
  );
}
