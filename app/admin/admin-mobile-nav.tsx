"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, MapPin, MessageSquareText, Truck } from "lucide-react";
import type { ReactNode } from "react";

const sections = [
  { href: "/admin/tracking", label: "التتبع", Icon: MapPin },
  { href: "/admin/orders", label: "الطلبات", Icon: ClipboardList },
  { href: "/admin/couriers", label: "المندوبون", Icon: Truck },
  { href: "/admin/feedback", label: "الدعم", Icon: MessageSquareText },
];

export default function AdminMobileNav({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/admin/login";

  return (
    <>
      <div
        className={
          isLoginPage
            ? undefined
            : "pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0"
        }
      >
        {children}
      </div>
      {!isLoginPage ? (
        <nav
          aria-label="التنقل بين أقسام الإدارة"
          className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 px-2 pt-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur md:hidden"
          dir="rtl"
        >
          <div className="mx-auto grid max-w-xl grid-cols-4 gap-1">
            {sections.map(({ href, label, Icon }) => {
              const isActive = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-bold transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    isActive
                      ? "bg-teal-50 text-teal-800"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  }`}
                >
                  <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                  <span className="truncate">{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}
    </>
  );
}
