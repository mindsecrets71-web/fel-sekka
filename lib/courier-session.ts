import { auth } from "@/auth";
import { prisma } from "@/lib/db";

export async function getActiveCourierAccess() {
  const session = await auth();
  const courierId = session?.user?.courierId;

  if (session?.user?.role !== "courier" || !courierId) {
    return { ok: false as const, status: 401, error: "يرجى تسجيل الدخول بحساب مندوب." };
  }

  const courier = await prisma.courier.findFirst({
    where: { id: courierId, isActive: true },
    select: {
      id: true,
      username: true,
      fullName: true,
      phone: true,
      isAvailable: true,
      lastSeenAt: true,
    },
  });

  if (!courier) {
    return { ok: false as const, status: 403, error: "حساب المندوب غير متاح." };
  }

  return { ok: true as const, courier };
}
