import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const governorateName = "السويس";

const suezAreas = [
  { nameAr: "الحرية – التوافقية", areaReferencePriceEgp: 30 },
  { nameAr: "النهضة – الكوثر – أحد – اليسر – الفردوس – الرحاب – الميز", areaReferencePriceEgp: 30 },
  { nameAr: "الشهداء – غولي – زويل – الملك عبدالله – الزهراء", areaReferencePriceEgp: 40 },
  { nameAr: "المستعمرة – صلاح نسيم – أنابيب البترول – عرب الدبور – ورش بتروجت – كبانون – زايد – عرب المعمل – الصفا – سوميد", areaReferencePriceEgp: 40 },
  { nameAr: "كهرباء عتاقة – السادات – الساحل", areaReferencePriceEgp: 60 },
  { nameAr: "السويس للصلب", areaReferencePriceEgp: 80 },
  { nameAr: "درفلة 3 – صافولا – المطاحن", areaReferencePriceEgp: 120 },
  { nameAr: "المنطقة الحرة – الأدبية – ميناء الأدبية – الأتكة", areaReferencePriceEgp: 150 },
  { nameAr: "موشي – حرفيين – فيصل – الصباح – الأمل", areaReferencePriceEgp: 22 },
  { nameAr: "المستقبل – الإسعاف – الموقف – التعاونيات – مبارك", areaReferencePriceEgp: 70 },
  { nameAr: "مساكن شل – شارع ناصر – العبور – المثلث", areaReferencePriceEgp: 40 },
  { nameAr: "الزراير – الملاحة – الغوري – الباسل – المدينة – السادات – الألبان – اليهودية – النيل – الترعة – عرابي – السويس – الهاويس – الغريب – الخضر", areaReferencePriceEgp: 40 },
  { nameAr: "الكورنيش القديم", areaReferencePriceEgp: 45 },
  { nameAr: "الكورنيش – حوض الدرس – بورتوفيق – السيد هاشم – الهيشة", areaReferencePriceEgp: 50 },
  { nameAr: "الفار – أبو عارف", areaReferencePriceEgp: 60 },
  { nameAr: "أبو عثمان – ك جوهري – سكة البنا – منشية علي حسن", areaReferencePriceEgp: 80 },
  { nameAr: "المشروع – منشية الرجولة – كوبري الشعراوية", areaReferencePriceEgp: 80 },
  { nameAr: "قرية عامر", areaReferencePriceEgp: 120 },
  { nameAr: "البطوارئ – العمدة – عجرود – قيادة الجيش", areaReferencePriceEgp: 130 },
  { nameAr: "46 – بطوارئ – السمدة – مجاورة – قيادة الجيش", areaReferencePriceEgp: 120 },
  { nameAr: "أبو سيال – أبو حسين – 109", areaReferencePriceEgp: 150 },
  { nameAr: "المدينة الصناعية – المدرسة الميكانيكية – كتيبة الجيش", areaReferencePriceEgp: 50 },
  { nameAr: "كارتة السادات", areaReferencePriceEgp: 70 },
  { nameAr: "السلام 1", areaReferencePriceEgp: 40 },
  { nameAr: "السلام 2", areaReferencePriceEgp: 45 },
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