import type { ReactNode } from "react";
import AdminMobileNav from "./admin-mobile-nav";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminMobileNav>{children}</AdminMobileNav>;
}
