import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const areas = [
  // السعر 30
  { name: "الحرية – التوافقية", price: 30 },
  { name: "النهضة – الكوثر – أحد – اليسر – الفردوس – الرحاب – الميز", price: 30 },
  // السعر 40
  { name: "الشهداء – غولي – زويل – الملك عبدالله – الزهراء", price: 40 },
  { name: "المستعمرة – صلاح نسيم – أنابيب البترول – عرب الدبور – ورش بتروجت – كبانون – زايد – عرب المعمل – الصفا – سوميد", price: 40 },
  { name: "الزراير", price: 40 },
  { name: "الملاحة", price: 40 },
  { name: "الغوري", price: 40 },
  { name: "الباسل", price: 40 },
  { name: "المدينة", price: 40 },
  { name: "السادات", price: 60 }, // اخترنا السعر الأعلى (60)
  { name: "الألبان", price: 40 },
  { name: "اليهودية", price: 40 },
  { name: "النيل", price: 40 },
  { name: "الترعة", price: 40 },
  { name: "عرابي", price: 40 },
  { name: "السويس", price: 40 },
  { name: "الهاويس", price: 40 },
  { name: "الغريب", price: 40 },
  { name: "الخضر", price: 40 },
  { name: "مساكن شل – شارع ناصر – العبور – المثلث", price: 40 },
  { name: "السلام 1", price: 40 },
  { name: "السلام 2", price: 45 },
  // السعر 60
  { name: "كهرباء عتاقة – السادات – الساحل", price: 60 },
  { name: "الفار – أبو عارف", price: 60 },
  // السعر 70
  { name: "المستقبل – الإسعاف – الموقف – التعاونيات – مبارك", price: 70 },
  { name: "كارتة السادات", price: 70 },
  // السعر 80
  { name: "السويس للصلب", price: 80 },
  { name: "أبو عثمان – ك جوهري – سكة البنا – منشية علي حسن", price: 80 },
  { name: "المشروع – منشية الرجولة – كوبري الشعراوية", price: 80 },
  // السعر 120
  { name: "درفلة 3 – صافولا – المطاحن", price: 120 },
  { name: "قرية عامر", price: 120 },
  { name: "46 – بطوارئ – السمدة – مجاورة – قيادة الجيش", price: 120 },
  // السعر 130
  { name: "البطوارئ – العمدة – عجرود – قيادة الجيش", price: 130 }, // اخترنا السعر الأعلى (130)
  // السعر 150
  { name: "المنطقة الحرة – الأدبية – ميناء الأدبية – الأتكة", price: 150 },
  { name: "أبو سيال – أبو حسين – 109", price: 150 },
  // السعر 50
  { name: "الكورنيش – حوض الدرس – بورتوفيق – السيد هاشم – الهيشة", price: 50 },
  { name: "المدينة الصناعية – المدرسة الميكانيكية – كتيبة الجيش", price: 50 },
  // السعر 45
  { name: "الكورنيش القديم", price: 45 },
  // السعر 22
  { name: "موشي – حرفيين – فيصل – الصباح – الأمل", price: 22 },
];

async function main() {
  const suez = await prisma.governorate.findUnique({ where: { nameAr: "السويس" } });
  if (!suez) {
    throw new Error("محافظة السويس غير موجودة. شغل seed المحافظات الأول.");
  }

  for (const area of areas) {
    await prisma.area.upsert({
      where: { governorateId_nameAr: { governorateId: suez.id, nameAr: area.name } },
      update: { areaReferencePriceEgp: area.price },
      create: { nameAr: area.name, governorateId: suez.id, areaReferencePriceEgp: area.price },
    });
  }
  console.log(`✅ تم إضافة ${areas.length} منطقة بأسعارها.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });