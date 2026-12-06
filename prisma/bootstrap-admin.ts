import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";

const prisma = new PrismaClient();

async function main() {
  const parsedEmail = z.string().trim().email().safeParse(process.env.INITIAL_ADMIN_EMAIL);
  if (!parsedEmail.success) {
    throw new Error("اضبط INITIAL_ADMIN_EMAIL ببريد Google المعتمد للمشرف.");
  }

  const email = parsedEmail.data.toLowerCase();
  await prisma.admin.upsert({
    where: { email },
    update: { role: "admin", isActive: true },
    create: { email, role: "admin", isActive: true },
  });

  console.log(`تم تفعيل صلاحية المشرف للحساب ${email}.`);
}

main()
  .catch((error) => {
    console.error("تعذر تهيئة حساب المشرف:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
