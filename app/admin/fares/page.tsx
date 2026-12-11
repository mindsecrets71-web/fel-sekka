import { Suspense } from "react";
import { redirect } from "next/navigation";
import { listAdminFares } from "@/lib/admin-fares";
import { getCurrentAdmin } from "@/lib/admin-auth";
import PricingManager from "./fare-manager";
import { mapPricingData } from "./pricingData";

export default function AdminFaresPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 px-4 py-12">
          <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="font-semibold text-slate-700">جارٍ التحقق من الصلاحيات...</p>
          </section>
        </main>
      }
    >
      <AdminFaresContent />
    </Suspense>
  );
}

async function AdminFaresContent() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  const initialData = await listAdminFares();
  return <PricingManager initialData={mapPricingData(initialData)} />;
}
