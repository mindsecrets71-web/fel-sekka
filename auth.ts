import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { findAdminByEmail } from "@/lib/admin-access";

const authSecret = process.env.AUTH_SECRET;
if (!authSecret) {
  throw new Error("The AUTH_SECRET environment variable is required.");
}

const authUrl = process.env.AUTH_URL?.trim();
const authRedirectProxyUrl = authUrl
  ? new URL("/api/auth", authUrl).toString()
  : undefined;

const sessionMaxAge = 30 * 24 * 60 * 60;
const isProduction = process.env.NODE_ENV === "production";

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: authSecret,
  trustHost: true,
  redirectProxyUrl: authRedirectProxyUrl,
  useSecureCookies: isProduction,
  session: {
    strategy: "jwt",
    maxAge: sessionMaxAge,
  },
  jwt: {
    maxAge: sessionMaxAge,
  },
  cookies: {
    sessionToken: {
      options: {
        httpOnly: true,
        sameSite: "lax",
        secure: isProduction,
        path: "/",
        maxAge: sessionMaxAge,
      },
    },
    pkceCodeVerifier: {
      options: {
        httpOnly: true,
        sameSite: "lax",
        secure: isProduction,
        path: "/",
        maxAge: 15 * 60,
      },
    },
  },
  providers: [
    Google({
  clientId: process.env.AUTH_GOOGLE_ID,
  clientSecret: process.env.AUTH_GOOGLE_SECRET,
}),
    Credentials({
      credentials: {
        email: {},
        password: {},
      },
      async authorize(credentials) {
        const email = typeof credentials.email === "string" ? credentials.email.trim() : "";
        const password = typeof credentials.password === "string" ? credentials.password : "";
        if (!email || !password) return null;

        const admin = await prisma.admin.findFirst({
          where: {
            email: { equals: email, mode: "insensitive" },
            role: "admin",
            isActive: true,
          },
          select: { id: true, email: true, passwordHash: true },
        });
        if (!admin?.passwordHash || !(await bcrypt.compare(password, admin.passwordHash))) {
          return null;
        }

        return { id: admin.id, name: admin.email, email: admin.email, role: "admin" };
      },
    }),
    Credentials({
      id: "courier-credentials",
      name: "Courier credentials",
      credentials: {
        username: {},
        password: {},
      },
      async authorize(credentials) {
        const username = typeof credentials.username === "string" ? credentials.username.trim() : "";
        const password = typeof credentials.password === "string" ? credentials.password : "";
        if (!username || !password) return null;

        const courier = await prisma.courier.findFirst({
          where: { username, isActive: true },
          select: { id: true, username: true, fullName: true, passwordHash: true },
        });
        if (!courier?.passwordHash || !(await bcrypt.compare(password, courier.passwordHash))) {
          return null;
        }

        return {
          id: courier.id,
          name: courier.fullName,
          role: "courier",
          courierId: courier.id,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      try {
        console.log("[signIn] attempt:", {
          email: user.email,
          provider: account?.provider,
        });

        if (account?.provider === "courier-credentials") {
          if (!user.id) return false;
          const courier = await prisma.courier.findFirst({
            where: { id: user.id, isActive: true },
            select: { id: true },
          });
          return Boolean(courier);
        }

        if (!user.email) return false;

        if (account?.provider === "credentials") {
          const admin = await findAdminByEmail(user.email);
          return Boolean(admin?.isActive);
        }

        const admin = await findAdminByEmail(user.email);
        if (admin) {
          console.log("[signIn] admin found, isActive:", admin.isActive);
          return admin.isActive;
        }

        const existingUser = await prisma.customer.findUnique({
          where: { email: user.email },
        });

        if (!existingUser) {
          console.log("[signIn] creating new customer:", user.email);
          await prisma.customer.create({
            data: {
              email: user.email,
              fullName: null,
            },
          });
        }

        console.log("[signIn] success:", user.email);
        return true;
      } catch (err) {
        console.error("[signIn] ERROR:", err);
        return false;
      }
    },
    async jwt({ token, user }) {
      if (user) {
        if (user.role === "courier") {
          token.role = "courier";
          token.sub = user.id;
        } else {
          delete token.role;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token.role === "courier" && token.sub) {
        session.user.id = token.sub;
        session.user.courierId = token.sub;
        session.user.role = "courier";
        return session;
      }

      if (session.user?.email) {
        const admin = await findAdminByEmail(session.user.email);
        if (admin) {
          if (admin.isActive) {
            session.user.id = admin.id;
            session.user.role = "admin";
          }
          return session;
        }

        const dbUser = await prisma.customer.findUnique({
          where: { email: session.user.email },
          select: { id: true, fullName: true, governorate: true, phone: true },
        });
        if (dbUser) {
          session.user.id = dbUser.id;
          session.user.role = "customer";
          session.user.fullName = dbUser.fullName;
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