import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import CourierManager from "./courier-manager";

export default function AdminCouriersPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 p-8 text-center text-slate-700">
          جارٍ التحقق من صلاحيات الإدارة...
        </main>
      }
    >
      <AdminCouriersContent />
    </Suspense>
  );
}

async function AdminCouriersContent() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return <CourierManager />;
}
