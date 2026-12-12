import "next-auth";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    fullName?: string | null;
    governorate?: string | null;
    phone?: string | null;
    role?: "admin" | "customer";
  }

  interface Session {
    user: {
      id?: string;
      fullName?: string | null;
      governorate?: string | null;
      phone?: string | null;
      role?: "admin" | "customer";
    } & DefaultSession["user"];
  }
}
