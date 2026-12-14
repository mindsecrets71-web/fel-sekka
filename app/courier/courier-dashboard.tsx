"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";

type CourierProfile = {
  fullName: string;
  username: string;
  isAvailable: boolean;
};

function getErrorMessage(value: unknown, fallback: string) {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    return value.error;
  }
  return fallback;
}

export default function CourierDashboard({ courier }: { courier: CourierProfile }) {
  const [isAvailable, setIsAvailable] = useState(courier.isAvailable);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState("");
  const [presenceError, setPresenceError] = useState("");

  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;

    async function refreshPresence() {
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;

      try {
        const response = await fetch("/api/courier/me", {
          cache: "no-store",
          signal: requestController.signal,
        });
        const data: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(getErrorMessage(data, "تعذر تحديث وقت آخر ظهور."));
        }
        if (active) setPresenceError("");
      } catch (presenceUpdateError) {
        if (active && !requestController.signal.aborted) {
          setPresenceError(
            presenceUpdateError instanceof Error
              ? presenceUpdateError.message
              : "تعذر تحديث وقت آخر ظهور.",
          );
        }
      }
    }

    void refreshPresence();
    const intervalId = window.setInterval(() => void refreshPresence(), 5 * 60 * 1000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(intervalId);
    };
  }, []);

  async function toggleAvailability() {
    setIsUpdating(true);
    setError("");

    try {
      const response = await fetch("/api/courier/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: !isAvailable }),
      });
      const data: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(getErrorMessage(data, "تعذر تحديث حالة التوفر."));
      }
      if (
        typeof data !== "object" ||
        data === null ||
        !("isAvailable" in data) ||
        typeof data.isAvailable !== "boolean"
      ) {
        throw new Error("استجابة حالة التوفر غير صالحة.");
      }

      setIsAvailable(data.isAvailable);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "تعذر تحديث حالة التوفر.");
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10" dir="rtl">
      <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-teal-700">في السكة · لوحة المندوب</p>
            <h1 className="mt-2 text-3xl font-extrabold text-slate-900">{courier.fullName}</h1>
            <p className="mt-2 text-sm text-slate-500" dir="ltr">{courier.username}</p>
            {presenceError ? (
              <p role="status" className="mt-2 text-sm font-semibold text-amber-700">
                {presenceError}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/courier/login" })}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            تسجيل الخروج
          </button>
        </div>

        <div className="mt-8 rounded-2xl bg-slate-50 p-5">
          <p className="font-bold text-slate-800">حالة التوفر</p>
          <p className={`mt-2 text-sm font-semibold ${isAvailable ? "text-emerald-700" : "text-slate-500"}`}>
            {isAvailable ? "متاح لاستلام الطلبات" : "غير متاح حالياً"}
          </p>
          <button
            type="button"
            onClick={toggleAvailability}
            disabled={isUpdating}
            aria-pressed={isAvailable}
            className={`mt-5 min-h-12 w-full rounded-xl px-5 font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${
              isAvailable ? "bg-slate-600 hover:bg-slate-700" : "bg-teal-700 hover:bg-teal-800"
            }`}
          >
            {isUpdating ? "جارٍ التحديث..." : isAvailable ? "تغيير إلى غير متاح" : "تغيير إلى متاح"}
          </button>
          {error ? <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}
        </div>
      </section>
    </main>
  );
}
