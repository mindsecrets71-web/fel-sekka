"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";

export default function CourierLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      const result = await signIn("courier-credentials", {
        username,
        password,
        callbackUrl: "/courier",
        redirect: false,
      });

      if (result?.error) {
        setError("اسم المستخدم أو كلمة المرور غير صحيحة.");
      } else if (result?.url) {
        try {
          await fetch("/api/courier/availability", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            cache: "no-store",
            body: JSON.stringify({ isAvailable: true }),
          });
        } catch (availabilityError) {
          console.error("Failed to enable courier availability:", availabilityError);
        }
        window.location.assign(result.url);
      } else {
        setError("تعذر إتمام تسجيل الدخول. حاول مرة أخرى.");
      }
    } catch (submitError) {
      console.error("Courier sign-in failed:", submitError);
      setError("تعذر تسجيل الدخول الآن. حاول مرة أخرى.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10" dir="rtl">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-lg">
        <p className="text-sm font-bold text-teal-700">في السكة · مندوب الشحن</p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">تسجيل دخول المندوب</h1>
        <p className="mt-3 leading-7 text-slate-600">أدخل اسم المستخدم وكلمة المرور للمتابعة.</p>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="courier-username" className="mb-2 block font-semibold text-slate-800">
              اسم المستخدم
            </label>
            <input
              id="courier-username"
              name="username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="أدخل اسم المستخدم"
              className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div>
            <label htmlFor="courier-password" className="mb-2 block font-semibold text-slate-800">
              كلمة المرور
            </label>
            <input
              id="courier-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="أدخل كلمة المرور"
              className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            />
          </div>

          {error ? (
            <p role="alert" className="text-sm font-semibold text-red-700">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isSubmitting}
            className="min-h-12 w-full rounded-xl bg-teal-700 px-5 font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}
          </button>
        </form>

        <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-teal-700 underline">
          العودة إلى تسجيل دخول العملاء
        </Link>
      </section>
    </main>
  );
}
