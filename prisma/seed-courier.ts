import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("changeme123", 12);
  const courier = await prisma.courier.upsert({
    where: { username: "courier1" },
    update: { passwordHash, isActive: true },
    create: {
      username: "courier1",
      passwordHash,
      fullName: "مندوب تجريبي",
      phone: "courier1-test",
    },
    select: { id: true, username: true },
  });

  console.log(`Test courier ready: ${courier.username} (${courier.id})`);
}

main()
  .catch((error) => {
    console.error("Failed to seed test courier:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
