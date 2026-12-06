import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { findAdminByEmail } from "@/lib/admin-access";

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-teal-50 p-6 text-teal-900" dir="rtl">
          جارٍ التحقق من تسجيل الدخول...
        </main>
      }
    >
      <AuthenticatedHome />
    </Suspense>
  );
}

async function AuthenticatedHome() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const email = session.user?.email?.trim();
  if (!email) {
    redirect("/login");
  }

  const admin = await findAdminByEmail(email);
  if (admin) {
    if (!admin.isActive) {
      redirect("/login");
    }
    return <HomeContent />;
  }

  const customer = await prisma.customer.findUnique({
    where: { email },
    select: { fullName: true, phone: true, governorate: true, isActive: true },
  });

  if (!customer?.isActive) {
    redirect("/login");
  }

  if (
    !customer.fullName?.trim() ||
    !customer.phone?.trim() ||
    !customer.governorate?.trim()
  ) {
    redirect("/complete-profile");
  }

  return <HomeContent />;
}

function HomeContent() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-gradient-to-b from-teal-50 to-white">
      <div className="w-24 h-24 bg-teal-600 rounded-full flex items-center justify-center mb-8 shadow-lg shadow-teal-200">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0" />
        </svg>
      </div>
      <h1 className="text-4xl font-bold text-teal-700 mb-2 text-center">Fel Sekka</h1>
      <p className="text-gray-500 mb-10 text-center text-lg">اطلب توصيلك بسهولة وسرعة من مكانك</p>

      <div className="w-full max-w-sm flex flex-col gap-4">
        <Link href="/create-order" className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold py-4 rounded-xl shadow-md transition-all text-center flex items-center justify-center gap-2">
          اعمل طلبك بسهولة
        </Link>
        <Link href="/track-order" className="w-full bg-white hover:bg-gray-50 text-teal-700 border-2 border-teal-600 font-bold py-4 rounded-xl shadow-sm transition-all text-center flex items-center justify-center gap-2">
          متابعة طلبك
        </Link>
        <Link href="/feedback" className="w-full bg-white hover:bg-gray-50 text-gray-600 border-2 border-gray-300 font-bold py-4 rounded-xl shadow-sm transition-all text-center flex items-center justify-center gap-2">
          الشكاوى والمقترحات
        </Link>
      </div>
    </main>
  );
}