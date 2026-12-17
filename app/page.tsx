import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { findAdminByEmail } from "@/lib/admin-access";
import HomeContent from "@/app/home-content";
import { isPromoActive } from "@/lib/promo";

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
    return <HomeContent promoActive={isPromoActive()} />;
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

  return (
    <HomeContent
      promoActive={isPromoActive()}
      customerFullName={customer.fullName ?? ""}
      customerPhone={customer.phone ?? ""}
      customerGovernorate={customer.governorate ?? ""}
    />
  );
}