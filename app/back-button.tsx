"use client";

import { usePathname, useRouter } from "next/navigation";

export default function BackButton() {
  const pathname = usePathname();
  const router = useRouter();

  if (pathname === "/") return null;

  function goBack() {
    if (window.history.length > 1) {
      router.back();
      return;
    }

    router.push("/");
  }

  return (
    <div className="w-full border-b border-slate-200/70 bg-white/80 px-4 py-2 sm:px-6">
      <button
        type="button"
        onClick={goBack}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-bold text-teal-800 transition hover:bg-teal-50 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
        aria-label="رجوع إلى الصفحة السابقة"
      >
        <svg
          aria-hidden="true"
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 18 6-6-6-6" />
          <path d="M15 12H3" />
        </svg>
        <span>رجوع</span>
      </button>
    </div>
  );
}
