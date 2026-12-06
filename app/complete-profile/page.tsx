import { Suspense } from "react";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { findAdminByEmail } from "@/lib/admin-access";
import { redirect } from "next/navigation";
import CompleteProfileForm from "./profile-form";

export default function CompleteProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
          جاري التحقق من الحساب...
        </main>
      }
    >
      <CompleteProfileGate />
    </Suspense>
  );
}

async function CompleteProfileGate() {
  const session = await auth();
  const email = session?.user?.email?.trim();

  if (!email) {
    redirect("/login");
  }

  const admin = await findAdminByEmail(email);
  if (admin) {
    redirect(admin.isActive ? "/admin/orders" : "/login");
  }

  const customer = await prisma.customer.findUnique({
    where: { email },
    select: {
      fullName: true,
      phone: true,
      governorate: true,
      isActive: true,
    },
  });

  if (!customer?.isActive) {
    redirect("/login");
  }

  if (
    customer.fullName?.trim() &&
    customer.phone?.trim() &&
    customer.governorate?.trim()
  ) {
    redirect("/");
  }

  return <CompleteProfileForm />;
}
