import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import FeedbackForm from "./feedback-form";
import { findAdminByEmail } from "@/lib/admin-access";
import { prisma } from "@/lib/db";

export default function FeedbackPage() {
  return (
    <Suspense
      fallback={<main className="min-h-screen bg-slate-50 p-8 text-center text-slate-700">جارٍ التحقق من الحساب...</main>}
    >
      <FeedbackContent />
    </Suspense>
  );
}

async function FeedbackContent() {
  const session = await auth();
  const email = session?.user?.email?.trim();
  if (!email) redirect("/login");

  const admin = await findAdminByEmail(email);
  if (admin) redirect(admin.isActive ? "/admin/orders" : "/login");

  const customer = await prisma.customer.findUnique({
    where: { email },
    select: { isActive: true, fullName: true, phone: true, governorate: true },
  });
  if (!customer?.isActive) redirect("/login");
  if (!customer.fullName?.trim() || !customer.phone?.trim() || !customer.governorate?.trim()) {
    redirect("/complete-profile");
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10" dir="rtl">
      <section className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <Link href="/" className="text-sm font-bold text-teal-800 underline">العودة للرئيسية</Link>
        <p className="mt-5 text-sm font-bold text-teal-800">في السكة · خدمة العملاء</p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">الشكاوى والمقترحات</h1>
        <p className="mt-3 leading-7 text-slate-600">
          شاركنا ملاحظاتك لتحسين الخدمة. تُرسل الرسالة إلى فريق الإدارة، ولا تظهر للعامة.
        </p>
        <FeedbackForm />
      </section>
    </main>
  );
}
