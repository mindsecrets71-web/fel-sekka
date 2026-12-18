import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { createInterface } from "node:readline";

const prisma = new PrismaClient();

const courierMatch = {
  OR: [
    { username: "courier1" },
    { username: { contains: "courier", mode: "insensitive" as const } },
    { username: { contains: "عمر", mode: "insensitive" as const } },
    { fullName: { contains: "عمر", mode: "insensitive" as const } },
    { fullName: { contains: "كورير", mode: "insensitive" as const } },
  ],
};

async function askForConfirmation(question: string) {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const answer = await new Promise<string>((resolve) => {
      rl.question(question, resolve);
    });
    return answer.trim().toUpperCase() === "DELETE";
  } finally {
    rl.close();
  }
}

async function main() {
  const couriers = await prisma.courier.findMany({
    where: courierMatch,
    select: { id: true, username: true, fullName: true },
  });

  if (couriers.length === 0) {
    console.log("لم يتم العثور على أي مندوب مطابق لشروط الحذف.");
    return;
  }

  const courierIds = couriers.map((courier) => courier.id);
  const [
    attachedOrders,
    pushSubscriptions,
    deliveryReports,
    ratings,
    deliveryAssignments,
    availabilityEvents,
    actorOrderEvents,
  ] = await Promise.all([
    prisma.order.count({ where: { courierId: { in: courierIds } } }),
    prisma.pushSubscription.count({ where: { courierId: { in: courierIds } } }),
    prisma.deliveryReport.count({ where: { courierId: { in: courierIds } } }),
    prisma.rating.count({ where: { courierId: { in: courierIds } } }),
    prisma.deliveryAssignment.count({ where: { courierId: { in: courierIds } } }),
    prisma.courierAvailabilityEvent.count({ where: { courierId: { in: courierIds } } }),
    prisma.orderEvent.count({ where: { actorId: { in: courierIds } } }),
  ]);

  console.log("تقرير ما قبل الحذف:");
  console.log(`عدد المندوبين المطابقين: ${couriers.length}`);
  for (const courier of couriers) {
    console.log(`- ${courier.fullName} (${courier.username}) [${courier.id}]`);
  }
  console.log(`عدد الطلبات التي ستفصل عن المندوبين: ${attachedOrders}`);
  console.log(`عدد الاشتراكات التي ستحذف: ${pushSubscriptions}`);
  console.log(`عدد تقارير التسليم التي ستحذف: ${deliveryReports}`);
  console.log(`عدد التقييمات التي ستحذف: ${ratings}`);
  console.log(`عدد توزيعات التسليم التي ستحذف: ${deliveryAssignments}`);
  console.log(`عدد أحداث توفر المندوبين التي ستحذف: ${availabilityEvents}`);
  console.log(`عدد أحداث الطلبات التي ستحذف حسب actorId: ${actorOrderEvents}`);

  const confirmed = await askForConfirmation(
    'اكتب "DELETE" في حقل الإدخال للتأكيد النهائي، أو اضغط Enter للإلغاء: ',
  );

  if (!confirmed) {
    console.log("تم إلغاء الحذف دون تغيير أي بيانات.");
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.order.updateMany({
      where: { courierId: { in: courierIds } },
      data: { courierId: null },
    });
    await tx.pushSubscription.deleteMany({ where: { courierId: { in: courierIds } } });
    await tx.deliveryReport.deleteMany({ where: { courierId: { in: courierIds } } });
    await tx.rating.deleteMany({ where: { courierId: { in: courierIds } } });
    await tx.deliveryAssignment.deleteMany({ where: { courierId: { in: courierIds } } });
    await tx.courierAvailabilityEvent.deleteMany({ where: { courierId: { in: courierIds } } });
    await tx.orderEvent.deleteMany({ where: { actorId: { in: courierIds } } });
    await tx.courier.deleteMany({
      where: {
        id: { in: courierIds },
        ...courierMatch,
      },
    });
  });

  const remaining = await prisma.courier.count({
    where: {
      id: { in: courierIds },
    },
  });

  console.log("تقرير ما بعد الحذف:");
  console.log(`تم حذف ${couriers.length - remaining} من المندوبين المطابقين.`);
  for (const courier of couriers) {
    console.log(`- ${courier.fullName} (${courier.username})`);
  }
  console.log(`المندوبون المطابقون المتبقون: ${remaining}`);
  console.log(`الطلبات المفصولة: ${attachedOrders}`);
  console.log(`الاشتراكات المحذوفة: ${pushSubscriptions}`);
  console.log(`تقارير التسليم المحذوفة: ${deliveryReports}`);
  console.log(`التقييمات المحذوفة: ${ratings}`);
  console.log(`توزيعات التسليم المحذوفة: ${deliveryAssignments}`);
  console.log(`أحداث التوفر المحذوفة: ${availabilityEvents}`);
  console.log(`أحداث الطلبات المحذوفة: ${actorOrderEvents}`);
}

main()
  .catch((error) => {
    console.error("تعذر حذف المندوبين:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
