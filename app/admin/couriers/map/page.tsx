import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import CourierMapClient from "./courier-map-client";

export default function AdminCourierMapPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 p-8 text-center text-slate-700">
          جارٍ تحميل خريطة المندوبين...
        </main>
      }
    >
      <AdminCourierMapContent />
    </Suspense>
  );
}

async function AdminCourierMapContent() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return <CourierMapClient />;
}
