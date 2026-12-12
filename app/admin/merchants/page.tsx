import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import MerchantManager from "./merchant-manager";

export default function AdminMerchantsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 p-8 text-center text-slate-700">
          جارٍ التحقق من صلاحيات الإدارة...
        </main>
      }
    >
      <AdminMerchantsContent />
    </Suspense>
  );
}

async function AdminMerchantsContent() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return <MerchantManager />;
}
