import { prisma } from "@/lib/db";

export async function findAdminByEmail(email: string) {
  const normalizedEmail = email.trim();
  if (!normalizedEmail) return null;

  return prisma.admin.findFirst({
    where: {
      email: { equals: normalizedEmail, mode: "insensitive" },
      role: "admin",
    },
    select: { id: true, email: true, role: true, isActive: true },
  });
}

export async function findActiveAdminByEmail(email: string) {
  const admin = await findAdminByEmail(email);
  return admin?.isActive ? admin : null;
}
