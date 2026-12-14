import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import CourierDashboard from "./courier-dashboard";

export default async function CourierPage() {
  const session = await auth();
  const courierId = session?.user?.courierId;

  if (session?.user?.role !== "courier" || !courierId) {
    redirect("/courier/login");
  }

  const courier = await prisma.courier.findFirst({
    where: { id: courierId, isActive: true },
    select: { fullName: true, username: true, isAvailable: true },
  });
  if (!courier) {
    redirect("/courier/login");
  }

  return <CourierDashboard courier={courier} />;
}
