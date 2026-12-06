import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { prisma } from "@/lib/db";
import { findAdminByEmail } from "@/lib/admin-access";

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET,
  providers: [Google],
  callbacks: {
    async signIn({ user }) {
      if (!user.email) return false;

      const admin = await findAdminByEmail(user.email);
      if (admin) return admin.isActive;

      const existingUser = await prisma.customer.findUnique({
        where: { email: user.email },
      });

      if (!existingUser) {
        await prisma.customer.create({
          data: {
            email: user.email,
            fullName: user.name || null,
          },
        });
      }
      return true;
    },
    async session({ session }) {
      if (session.user?.email) {
        const admin = await findAdminByEmail(session.user.email);
        if (admin) {
          if (admin.isActive) session.user.role = "admin";
          return session;
        }

        const dbUser = await prisma.customer.findUnique({
          where: { email: session.user.email },
          select: { id: true, governorate: true, phone: true },
        });
        if (dbUser) {
          session.user.id = dbUser.id;
          session.user.role = "customer";
          session.user.governorate = dbUser.governorate;
          session.user.phone = dbUser.phone;
        }
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
});