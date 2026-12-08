import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { listAdminFeedback } from "@/lib/admin-feedback";
import AdminFeedbackManager from "./feedback-manager";

export default function AdminFeedbackPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-slate-50 p-8 text-center text-slate-700">جارٍ التحقق من الصلاحيات...</main>}>
      <AdminFeedbackContent />
    </Suspense>
  );
}

async function AdminFeedbackContent() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  const feedback = await listAdminFeedback();
  return (
    <AdminFeedbackManager
      initialItems={feedback.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
        repliedAt: item.repliedAt?.toISOString() ?? null,
      }))}
    />
  );
}
