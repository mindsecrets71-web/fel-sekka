import { auth } from "@/auth";
import { findActiveAdminByEmail } from "@/lib/admin-access";

export async function getCurrentAdmin() {
  const session = await auth();
  const email = session?.user?.email?.trim();

  if (session?.user?.role !== "admin" || !email) return null;

  return findActiveAdminByEmail(email);
}

export function isSameOriginRequest(request: Request) {
  const origin = request.headers.get("origin");
  return origin !== null && origin === new URL(request.url).origin;
}
