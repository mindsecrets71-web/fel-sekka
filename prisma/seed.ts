import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const areas = [
  // السعر 30
  { name: "الحرية", price: 30 },
  { name: "التوافقية", price: 30 },
  { name: "النهضة", price: 30 },
  { name: "الكوثر", price: 30 },
  { name: "أحد", price: 30 },
  { name: "اليسر", price: 30 },
  { name: "الفردوس", price: 30 },
  { name: "الرحاب", price: 30 },
  { name: "الميز", price: 30 },
  
  // السعر 40
  { name: "الشهداء", price: 40 },
  { name: "غولي", price: 40 },
  { name: "زويل", price: 40 },
  { name: "الملك عبدالله", price: 40 },
  { name: "الزهراء", price: 40 },
  { name: "المستعمرة", price: 40 },
  { name: "صلاح نسيم", price: 40 },
  { name: "أنابيب البترول", price: 40 },
  { name: "عرب الدبور", price: 40 },
  { name: "ورش بتروجت", price: 40 },
  { name: "كبانون", price: 40 },
  { name: "زايد", price: 40 },
  { name: "عرب المعمل", price: 40 },
  { name: "الصفا", price: 40 },
  { name: "سوميد", price: 40 },
  { name: "الزراير", price: 40 },
  { name: "الملاحة", price: 40 },
  { name: "الغوري", price: 40 },
  { name: "الباسل", price: 40 },
  { name: "المدينة", price: 40 },
  { name: "الألبان", price: 40 },
  { name: "اليهودية", price: 40 },
  { name: "النيل", price: 40 },
  { name: "الترعة", price: 40 },
  { name: "عرابي", price: 40 },
  { name: "السويس", price: 40 },
  { name: "الهاويس", price: 40 },
  { name: "الغريب", price: 40 },
  { name: "الخضر", price: 40 },
  { name: "مساكن شل", price: 40 },
  { name: "شارع ناصر", price: 40 },
  { name: "العبور", price: 40 },
  { name: "المثلث", price: 40 },
  { name: "السلام 1", price: 40 },
  { name: "السلام 2", price: 45 },
  
  // السعر 60
  { name: "كهرباء عتاقة", price: 60 },
  { name: "السادات", price: 60 },
  { name: "الساحل", price: 60 },
  { name: "الفار", price: 60 },
  { name: "أبو عارف", price: 60 },
  
  // السعر 70
  { name: "المستقبل", price: 70 },
  { name: "الإسعاف", price: 70 },
  { name: "الموقف", price: 70 },
  { name: "التعاونيات", price: 70 },
  { name: "مبارك", price: 70 },
  { name: "كارتة السادات", price: 70 },
  
  // السعر 80
  { name: "السويس للصلب", price: 80 },
  { name: "أبو عثمان", price: 80 },
  { name: "ك جوهري", price: 80 },
  { name: "سكة البنا", price: 80 },
  { name: "منشية علي حسن", price: 80 },
  { name: "المشروع", price: 80 },
  { name: "منشية الرجولة", price: 80 },
  { name: "كوبري الشعراوية", price: 80 },
  
  // السعر 120
  { name: "درفلة 3", price: 120 },
  { name: "صافولا", price: 120 },
  { name: "المطاحن", price: 120 },
  { name: "قرية عامر", price: 120 },
  { name: "46", price: 120 },
  { name: "بطوارئ", price: 120 },
  { name: "السمدة", price: 120 },
  { name: "مجاورة", price: 120 },
  { name: "قيادة الجيش", price: 130 },
  
  // السعر 130
  { name: "البطوارئ", price: 130 },
  { name: "العمدة", price: 130 },
  { name: "عجرود", price: 130 },
  
  // السعر 150
  { name: "المنطقة الحرة", price: 150 },
  { name: "الأدبية", price: 150 },
  { name: "ميناء الأدبية", price: 150 },
  { name: "الأتكة", price: 150 },
  { name: "أبو سيال", price: 150 },
  { name: "أبو حسين", price: 150 },
  { name: "109", price: 150 },
  
  // السعر 50
  { name: "الكورنيش", price: 50 },
  { name: "حوض الدرس", price: 50 },
  { name: "بورتوفيق", price: 50 },
  { name: "السيد هاشم", price: 50 },
  { name: "الهيشة", price: 50 },
  { name: "المدينة الصناعية", price: 50 },
  { name: "المدرسة الميكانيكية", price: 50 },
  { name: "كتيبة الجيش", price: 50 },
  
  // السعر 45
  { name: "الكورنيش القديم", price: 45 },
  
  // السعر 22
  { name: "موشي", price: 22 },
  { name: "حرفيين", price: 22 },
  { name: "فيصل", price: 22 },
  { name: "الصباح", price: 22 },
  { name: "الأمل", price: 22 },
];

async function main() {
  const suez = await prisma.governorate.findUnique({ where: { nameAr: "السويس" } });
  if (!suez) {
    throw new Error("محافظة السويس غير موجودة. شغل seed المحافظات الأول.");
  }

  // 1. مسح أسعار المناطق القديمة أولاً
  await prisma.areaFare.deleteMany({});
  console.log("✅ تم مسح أسعار المناطق القديمة.");

  // 2. مسح المناطق القديمة
  await prisma.area.deleteMany({ where: { governorateId: suez.id } });
  console.log("✅ تم مسح المناطق القديمة.");

  // 3. إضافة المناطق الجديدة
  for (const area of areas) {
    await prisma.area.create({
      data: {
        nameAr: area.name,
        governorateId: suez.id,
        areaReferencePriceEgp: area.price,
      },
    });
  }
  console.log(`✅ تم إضافة ${areas.length} منطقة بأسعارها.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });