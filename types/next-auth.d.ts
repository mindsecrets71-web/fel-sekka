import "next-auth";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    fullName?: string | null;
    governorate?: string | null;
    phone?: string | null;
    courierId?: string;
    role?: "admin" | "customer" | "courier";
  }

  interface Session {
    user: {
      id?: string;
      fullName?: string | null;
      governorate?: string | null;
      phone?: string | null;
      courierId?: string;
      role?: "admin" | "customer" | "courier";
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: "admin" | "customer" | "courier";
  }
}
