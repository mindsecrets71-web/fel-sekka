import { auth } from "@/auth";
import { findActiveAdminByEmail } from "@/lib/admin-access";
import { isSameOriginRequest } from "@/lib/request-origin";

export { isSameOriginRequest };

export async function getCurrentAdmin() {
  const session = await auth();
  const email = session?.user?.email?.trim();

  if (session?.user?.role !== "admin" || !email) return null;

  return findActiveAdminByEmail(email);
}

