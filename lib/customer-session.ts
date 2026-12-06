import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { findAdminByEmail } from "@/lib/admin-access";

type CustomerAccess =
  | { ok: true; customer: { id: string; email: string } }
  | { ok: false; status: 401 | 403; error: string };

export async function getActiveCustomerAccess(): Promise<CustomerAccess> {
  const session = await auth();
  const email = session?.user?.email?.trim();

  if (!email) {
    return { ok: false, status: 401, error: "يرجى تسجيل الدخول." };
  }

  if (await findAdminByEmail(email)) {
    return { ok: false, status: 403, error: "هذا المسار مخصص لحسابات العملاء." };
  }

  const customer = await prisma.customer.findUnique({
    where: { email },
    select: { id: true, email: true, isActive: true },
  });

  if (!customer?.isActive) {
    return { ok: false, status: 403, error: "حساب العميل غير متاح." };
  }

  return { ok: true, customer: { id: customer.id, email: customer.email } };
}
