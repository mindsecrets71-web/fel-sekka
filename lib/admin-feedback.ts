import { prisma } from "@/lib/db";

export async function listAdminFeedback() {
  return prisma.feedback.findMany({
    select: {
      id: true,
      type: true,
      message: true,
      createdAt: true,
      adminReply: true,
      repliedAt: true,
      customer: { select: { fullName: true, email: true, phone: true } },
      admin: { select: { email: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}
