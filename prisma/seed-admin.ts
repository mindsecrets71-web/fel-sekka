import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";

const prisma = new PrismaClient();

async function main() {
  const parsedEmail = z
    .string()
    .trim()
    .email()
    .safeParse(process.env.INITIAL_ADMIN_EMAIL ?? "admin@fel-sekka.local");
  if (!parsedEmail.success) {
    throw new Error("INITIAL_ADMIN_EMAIL must be a valid email address.");
  }

  const password = process.env.INITIAL_ADMIN_PASSWORD;
  if (!password) {
    throw new Error("Set INITIAL_ADMIN_PASSWORD before seeding the admin account.");
  }

  const email = parsedEmail.data.toLowerCase();
  const existingAdmin = await prisma.admin.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });
  if (existingAdmin) {
    console.log(`Admin account ${email} already exists; no changes were made.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.admin.create({
    data: { email, passwordHash, role: "admin", isActive: true },
  });

  console.log(`Created the initial admin account for ${email}.`);
}

main()
  .catch((error) => {
    console.error("Unable to seed the admin account:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
