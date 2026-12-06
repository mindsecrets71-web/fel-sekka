import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const governorateName = "السويس";

const suezAreas = [
  { nameAr: "تل القلزم", areaReferencePriceEgp: 40 },
  { nameAr: "صدقي", areaReferencePriceEgp: 40 },
  { nameAr: "الأربعين", areaReferencePriceEgp: 40 },
  { nameAr: "زرب", areaReferencePriceEgp: 40 },
  { nameAr: "السويس", areaReferencePriceEgp: 40 },
  { nameAr: "شارع الجيش", areaReferencePriceEgp: 40 },
  { nameAr: "أحمد عرابي", areaReferencePriceEgp: 40 },
  { nameAr: "الهاويس", areaReferencePriceEgp: 40 },
  { nameAr: "المدينة المنورة", areaReferencePriceEgp: 40 },
  { nameAr: "الباسل", areaReferencePriceEgp: 40 },
  { nameAr: "الترعة", areaReferencePriceEgp: 40 },
  { nameAr: "أول السور", areaReferencePriceEgp: 40 },
  { nameAr: "المدينة الصناعية", areaReferencePriceEgp: 40 },
  { nameAr: "المعمل", areaReferencePriceEgp: 40 },
  { nameAr: "مبارك", areaReferencePriceEgp: 40 },
  { nameAr: "التعاونيات", areaReferencePriceEgp: 40 },
  { nameAr: "الغريب", areaReferencePriceEgp: 30 },
  { nameAr: "شارع النيل", areaReferencePriceEgp: 30 },
  { nameAr: "الزراير", areaReferencePriceEgp: 30 },
  { nameAr: "أبو الحسن", areaReferencePriceEgp: 30 },
  { nameAr: "المثلث", areaReferencePriceEgp: 30 },
  { nameAr: "الكورنيش الجديد", areaReferencePriceEgp: 30 },
  { nameAr: "الملاحة", areaReferencePriceEgp: 30 },
  { nameAr: "السيد هاشم", areaReferencePriceEgp: 30 },
  { nameAr: "الهيشة", areaReferencePriceEgp: 30 },
  { nameAr: "السادات", areaReferencePriceEgp: 30 },
  { nameAr: "الألبان", areaReferencePriceEgp: 30 },
  { nameAr: "عمر بن الخطاب", areaReferencePriceEgp: 35 },
  { nameAr: "أبو عارف", areaReferencePriceEgp: 35 },
  { nameAr: "شارع ناصر", areaReferencePriceEgp: 35 },
  { nameAr: "مساكن شل", areaReferencePriceEgp: 35 },
  { nameAr: "العبور", areaReferencePriceEgp: 35 },
  { nameAr: "حي الكويت", areaReferencePriceEgp: 35 },
  { nameAr: "الإيمان", areaReferencePriceEgp: 35 },
  { nameAr: "الأمل", areaReferencePriceEgp: 35 },
  { nameAr: "الصباح", areaReferencePriceEgp: 35 },
  { nameAr: "فيصل", areaReferencePriceEgp: 35 },
  { nameAr: "حوض الدرس", areaReferencePriceEgp: 35 },
  { nameAr: "بورتوفيق", areaReferencePriceEgp: 35 },
  { nameAr: "السلام 1", areaReferencePriceEgp: 45 },
  { nameAr: "التوفيقية", areaReferencePriceEgp: 45 },
  { nameAr: "الكابنون", areaReferencePriceEgp: 50 },
  { nameAr: "النهضة", areaReferencePriceEgp: null },
  { nameAr: "السلام 2", areaReferencePriceEgp: null },
  { nameAr: "الرحاب", areaReferencePriceEgp: 50 },
  { nameAr: "الفردوس", areaReferencePriceEgp: 50 },
  { nameAr: "الحرية", areaReferencePriceEgp: 50 },
  { nameAr: "الصفا", areaReferencePriceEgp: 50 },
  { nameAr: "عدلي منصور", areaReferencePriceEgp: 50 },
  { nameAr: "الملك عبدالله", areaReferencePriceEgp: 50 },
  { nameAr: "عتاقة", areaReferencePriceEgp: 65 },
  { nameAr: "العمدة", areaReferencePriceEgp: 120 },
  { nameAr: "أبو سيال", areaReferencePriceEgp: 120 },
  { nameAr: "الأدبية", areaReferencePriceEgp: 120 },
];

const areaRenames = [
  { from: "الهوسيس", to: "الهاويس" },
  { from: "شل", to: "مساكن شل" },
  { from: "العممدة", to: "العمدة" },
];

async function main() {
  const statuses = [
    { code: "received", nameAr: "تم استلام الطلب", isFinal: false, sortOrder: 1 },
    { code: "reviewing", nameAr: "جاري مراجعة الطلب", isFinal: false, sortOrder: 2 },
    { code: "delivering", nameAr: "جاري التوصيل", isFinal: false, sortOrder: 3 },
    { code: "delivered", nameAr: "تم التوصيل", isFinal: true, sortOrder: 4 },
    { code: "cancelled", nameAr: "تم إلغاء الطلب", isFinal: true, sortOrder: 5 },
    { code: "waiting_courier", nameAr: "في انتظار تعيين مندوب", isFinal: false, sortOrder: 6 },
    { code: "courier_assigned", nameAr: "تم تعيين المندوب", isFinal: false, sortOrder: 7 },
    { code: "picked_up", nameAr: "تم استلام الشحنة من العميل", isFinal: false, sortOrder: 8 },
    { code: "in_transit", nameAr: "الطلب في الطريق", isFinal: false, sortOrder: 9 },
  ];

  await prisma.$transaction(async (transaction) => {
    const governorate = await transaction.governorate.upsert({
      where: { nameAr: governorateName },
      update: { isActive: true },
      create: { nameAr: governorateName },
    });

    await transaction.governorate.updateMany({
      where: { id: { not: governorate.id }, isActive: true },
      data: { isActive: false },
    });
    await transaction.area.updateMany({
      where: { governorateId: governorate.id, isActive: true },
      data: { isActive: false },
    });

    for (const rename of areaRenames) {
      const [oldArea, renamedArea] = await Promise.all([
        transaction.area.findUnique({
          where: {
            governorateId_nameAr: {
              governorateId: governorate.id,
              nameAr: rename.from,
            },
          },
          select: { id: true },
        }),
        transaction.area.findUnique({
          where: {
            governorateId_nameAr: {
              governorateId: governorate.id,
              nameAr: rename.to,
            },
          },
          select: { id: true },
        }),
      ]);

      if (oldArea && renamedArea) {
        throw new Error(
          `Both legacy and renamed area records exist: ${rename.from} -> ${rename.to}`,
        );
      }
      if (oldArea) {
        await transaction.area.update({
          where: { id: oldArea.id },
          data: { nameAr: rename.to },
        });
      }
    }

    const areasByPrice = new Map<
      number | null,
      (typeof suezAreas)[number][]
    >();
    for (const area of suezAreas) {
      const group = areasByPrice.get(area.areaReferencePriceEgp) ?? [];
      group.push(area);
      areasByPrice.set(area.areaReferencePriceEgp, group);
    }

    for (const [price, areas] of areasByPrice) {
      const names = areas.map((area) => area.nameAr);
      await transaction.area.createMany({
        data: areas.map(({ nameAr }) => ({
          governorateId: governorate.id,
          nameAr,
          areaReferencePriceEgp: price,
        })),
        skipDuplicates: true,
      });
      await transaction.area.updateMany({
        where: { governorateId: governorate.id, nameAr: { in: names } },
        data: { areaReferencePriceEgp: price, isActive: true },
      });
    }

    for (const status of statuses) {
      await transaction.orderStatus.upsert({
        where: { code: status.code },
        update: {
          nameAr: status.nameAr,
          isFinal: status.isFinal,
          sortOrder: status.sortOrder,
        },
        create: status,
      });
    }
  }, { maxWait: 10_000, timeout: 60_000 });

  console.log(
    `تم تجهيز ${suezAreas.length} منطقة لمحافظة ${governorateName} بالأسعار المرجعية.`,
  );
  console.log("تم الاحتفاظ بسجلات المناطق والمحافظات خارج النطاق مع تعطيلها دون حذفها.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });