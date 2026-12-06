"use client";

import Link from "next/link";
import { useState } from "react";

type FeedbackItem = {
  id: string;
  type: string;
  message: string;
  createdAt: string;
  adminReply: string | null;
  repliedAt: string | null;
  customer: { fullName: string | null; email: string; phone: string | null };
  admin: { email: string } | null;
};

function isFeedbackItem(value: unknown): value is FeedbackItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  const customer = item.customer;
  const admin = item.admin;
  return (
    typeof item.id === "string" &&
    typeof item.type === "string" &&
    typeof item.message === "string" &&
    typeof item.createdAt === "string" &&
    (item.adminReply === null || typeof item.adminReply === "string") &&
    (item.repliedAt === null || typeof item.repliedAt === "string") &&
    typeof customer === "object" &&
    customer !== null &&
    "email" in customer &&
    typeof customer.email === "string" &&
    "fullName" in customer &&
    (customer.fullName === null || typeof customer.fullName === "string") &&
    "phone" in customer &&
    (customer.phone === null || typeof customer.phone === "string") &&
    (admin === null ||
      (typeof admin === "object" &&
        admin !== null &&
        "email" in admin &&
        typeof admin.email === "string"))
  );
}

async function readError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return "تعذر تنفيذ الطلب.";
}

export default function AdminFeedbackManager({ initialItems }: { initialItems: FeedbackItem[] }) {
  const [items, setItems] = useState<FeedbackItem[]>(initialItems);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadFeedback() {
    try {
      const response = await fetch("/api/admin/feedback", { cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response));
      const result: unknown = await response.json();
      if (
        typeof result !== "object" ||
        result === null ||
        !("feedback" in result) ||
        !Array.isArray(result.feedback) ||
        !result.feedback.every(isFeedbackItem)
      ) {
        throw new Error("استجابة الشكاوى والمقترحات غير صالحة.");
      }
      const loaded = result.feedback;
      setError("");
      setItems(loaded);
      setDrafts(Object.fromEntries(loaded.map((item) => [item.id, item.adminReply ?? ""])));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحميل الرسائل.");
    }
  }

  async function saveReply(item: FeedbackItem) {
    setBusyId(item.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/feedback/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminReply: drafts[item.id] ?? "" }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setNotice("تم حفظ رد الإدارة.");
      await loadFeedback();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر حفظ الرد.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-5xl">
        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-teal-100">لوحة الإدارة</p>
              <h1 className="mt-2 text-2xl font-extrabold">الشكاوى والمقترحات</h1>
            </div>
            <nav className="flex flex-wrap gap-2">
              <Link href="/admin" className="rounded-xl border border-white/40 px-4 py-3 text-sm font-bold">الرئيسية</Link>
              <Link href="/admin/orders" className="rounded-xl border border-white/40 px-4 py-3 text-sm font-bold">الطلبات</Link>
            </nav>
          </div>
        </header>

        {error ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p> : null}
        {notice ? <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p> : null}
        {items.length === 0 && !error ? (
          <p className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 text-center text-slate-600">لا توجد رسائل حتى الآن.</p>
        ) : (
          <div className="mt-5 grid gap-4">
            {items.map((item) => (
              <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-bold text-slate-900">{item.type === "complaint" ? "شكوى" : "مقترح"}</h2>
                    <p className="mt-1 text-xs text-slate-500">{new Date(item.createdAt).toLocaleString("ar-EG")}</p>
                  </div>
                  <div className="text-sm text-slate-700">
                    <p>{item.customer.fullName || "بدون اسم مسجل"}</p>
                    <p dir="ltr">{item.customer.phone || "لا يوجد رقم هاتف مسجل"}</p>
                    <p>{item.customer.email}</p>
                  </div>
                </div>
                <p className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-7 text-slate-800">{item.message}</p>
                {item.admin ? <p className="mt-2 text-xs text-slate-500">آخر رد بواسطة {item.admin.email}{item.repliedAt ? ` · ${new Date(item.repliedAt).toLocaleString("ar-EG")}` : ""}</p> : null}
                <label className="mt-4 block text-sm font-bold text-slate-800">
                  رد الإدارة
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={drafts[item.id] ?? ""}
                    onChange={(event) => setDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                    className="mt-2 w-full rounded-xl border border-slate-300 p-3 font-normal leading-6"
                  />
                </label>
                <button
                  type="button"
                  disabled={busyId !== null || !(drafts[item.id] ?? "").trim()}
                  onClick={() => void saveReply(item)}
                  className="mt-3 min-h-11 rounded-xl bg-teal-700 px-5 font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {busyId === item.id ? "جارٍ الحفظ..." : "حفظ الرد"}
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
