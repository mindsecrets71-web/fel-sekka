import { Suspense } from "react";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { findAdminByEmail } from "@/lib/admin-access";
import { redirect } from "next/navigation";
import CustomerSettings from "./settings-client";

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-teal-50 p-6 text-teal-900" dir="rtl">
          جارٍ التحقق من الحساب...
        </main>
      }
    >
      <SettingsGate />
    </Suspense>
  );
}

async function SettingsGate() {
  const session = await auth();
  const email = session?.user?.email?.trim();
  if (!email) redirect("/login");

  const admin = await findAdminByEmail(email);
  if (admin) redirect(admin.isActive ? "/admin/orders" : "/login");

  const customer = await prisma.customer.findUnique({
    where: { email },
    select: { isActive: true },
  });
  if (!customer?.isActive) redirect("/login");

  return <CustomerSettings />;
}
