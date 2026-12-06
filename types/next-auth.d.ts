import "next-auth";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    governorate?: string | null;
    phone?: string | null;
    role?: "admin" | "customer";
  }

  interface Session {
    user: {
      id?: string;
      governorate?: string | null;
      phone?: string | null;
      role?: "admin" | "customer";
    } & DefaultSession["user"];
  }
}
