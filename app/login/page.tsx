"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function LoginPage() {
  const [promoActive, setPromoActive] = useState(false);

  useEffect(() => {
    fetch("/api/promo", { cache: "no-store" })
      .then((response) => response.json())
      .then((value: unknown) => {
        if (
          typeof value === "object" &&
          value !== null &&
          "active" in value &&
          typeof value.active === "boolean"
        ) {
          setPromoActive(value.active);
        }
      })
      .catch(() => setPromoActive(false));
  }, []);
  return (
    <main
      className="relative flex min-h-[calc(100dvh-57px)] items-center justify-center overflow-hidden bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-500 px-4 py-8 sm:px-6 sm:py-12"
      dir="rtl"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-white/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -left-32 h-[28rem] w-[28rem] rounded-full bg-teal-300/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10"
      />

      <motion.section
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="relative z-10 w-full max-w-md"
        aria-labelledby="login-heading"
      >
        <div className="rounded-3xl border border-white/50 bg-white/90 p-7 text-center shadow-[0_24px_70px_rgba(9,65,58,0.28)] backdrop-blur-xl sm:p-10">
          {promoActive && (
            <div className="mb-6 rounded-2xl border border-orange-200 bg-gradient-to-l from-orange-50 to-amber-50 px-4 py-3 text-sm font-black text-orange-800 shadow-sm">
              🎉 خصم 50% على أي طلب — العرض لمدة أسبوع فقط!
            </div>
          )}
          <div className="mx-auto mb-7 flex h-32 w-32 items-center justify-center rounded-full border border-white bg-white p-2 shadow-xl shadow-teal-950/10 ring-1 ring-teal-900/5">
            <div className="relative h-full w-full overflow-hidden rounded-full">
              <Image
                src="/logo.png"
                alt="شعار في السكة"
                fill
                className="object-contain"
                priority
                sizes="128px"
              />
            </div>
          </div>

          <p className="mb-2 text-sm font-bold tracking-wide text-teal-700">
            أهلاً بيك في طريقك الأسهل
          </p>
          <h1
            id="login-heading"
            className="text-3xl font-black tracking-tight text-gray-900 sm:text-4xl"
          >
            مرحباً بك في Fel Sekka
          </h1>
          <p className="mx-auto mt-3 max-w-xs text-sm leading-7 text-gray-500 sm:text-base">
            اطلب توصيلك بسهولة وسرعة من مكانك
          </p>

          <motion.button
            type="button"
            onClick={() => signIn("google", { callbackUrl: "/" })}
            whileHover={{ y: 2, boxShadow: "0 12px 24px rgba(15, 23, 42, 0.10)" }}
            whileTap={{ scale: 0.98, y: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 24 }}
            className="mt-8 flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-5 text-sm font-bold text-gray-800 shadow-sm transition-colors hover:border-gray-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-100 sm:text-base"
          >
            <span>تسجيل الدخول باستخدام Google</span>
            <svg aria-hidden="true" className="h-6 w-6 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
          </motion.button>

          <Link
            href="/courier/login"
            className="mt-4 flex min-h-12 w-full items-center justify-center rounded-2xl border border-teal-200 bg-teal-50 px-5 text-sm font-bold text-teal-800 transition hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-100"
          >
            مندوب الشحن
          </Link>

          <p className="mt-7 text-xs leading-6 text-gray-400">
            بالمتابعة، أنت توافق على شروط الاستخدام وسياسة الخصوصية.
          </p>
        </div>

        <p className="mt-5 text-center text-xs font-medium text-white/75">
          في السكة · توصيل أسهل كل يوم
        </p>
      </motion.section>
    </main>
  );
}
