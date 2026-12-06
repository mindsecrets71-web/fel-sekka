import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { findAdminByEmail } from "@/lib/admin-access";
import { saveCustomerProfile } from "@/lib/profile-completion";

export async function POST(request: Request) {
  let email: string | null | undefined;

  try {
    const session = await auth();
    email = session?.user?.email;
  } catch (error) {
    console.error("Failed to authenticate customer profile request:", error);
    return NextResponse.json({ error: "تعذر التحقق من تسجيل الدخول." }, { status: 500 });
  }

  if (!email) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول." }, { status: 401 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "بيانات الملف ليست بصيغة JSON صحيحة." }, { status: 400 });
  }

  try {
    const result = await saveCustomerProfile(email, input, {
      findAdminByEmail,
      findCustomerByEmail: (customerEmail) =>
        prisma.customer.findUnique({
          where: { email: customerEmail },
          select: { id: true, isActive: true },
        }),
      isActiveGovernorate: async (name) =>
        Boolean(
          await prisma.governorate.findFirst({
            where: { nameAr: name, isActive: true },
            select: { id: true },
          }),
        ),
      updateCustomerProfile: async (customerId, data) => {
        const result = await prisma.customer.updateMany({
          where: { id: customerId, isActive: true },
          data,
        });
        return result.count;
      },
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error("Failed to save customer profile:", error);
    return NextResponse.json({ error: "تعذر حفظ بيانات الحساب." }, { status: 500 });
  }
}
