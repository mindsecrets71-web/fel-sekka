"use client";

import Link from "next/link";
import { useState } from "react";

type ManagedArea = {
  id: number;
  nameAr: string;
  isActive: boolean;
  areaReferencePriceEgp: number | null;
};
type AreaDraft = { nameAr: string; referencePrice: string };

function isManagedArea(value: unknown): value is ManagedArea {
  if (typeof value !== "object" || value === null) return false;
  const area = value as Record<string, unknown>;
  return (
    typeof area.id === "number" &&
    typeof area.nameAr === "string" &&
    typeof area.isActive === "boolean" &&
    (area.areaReferencePriceEgp === null || typeof area.areaReferencePriceEgp === "number")
  );
}

async function readError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return "تعذر تنفيذ الطلب.";
}

export default function AreaManager({ initialAreas }: { initialAreas: ManagedArea[] }) {
  const [areas, setAreas] = useState<ManagedArea[]>(initialAreas);
  const [drafts, setDrafts] = useState<Record<number, AreaDraft>>({});
  const [newName, setNewName] = useState("");
  const [newReferencePrice, setNewReferencePrice] = useState("");
  const [busyAreaId, setBusyAreaId] = useState<number | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function parseReferencePrice(value: string) {
    if (!value.trim()) return null;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 1_000_000 ? parsed : undefined;
  }

  async function createArea(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = parseReferencePrice(newReferencePrice);
    if (price === undefined) {
      setError("أدخل سعرًا مرجعيًا صحيحًا أو اترك الحقل فارغًا.");
      return;
    }

    setIsCreating(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/areas/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameAr: newName, areaReferencePriceEgp: price }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const created: unknown = await response.json();
      if (!isManagedArea(created)) throw new Error("استجابة إضافة المنطقة غير صالحة.");
      setNewName("");
      setNewReferencePrice("");
      setAreas((current) => [...current, created].sort((first, second) =>
        Number(second.isActive) - Number(first.isActive) || first.nameAr.localeCompare(second.nameAr, "ar"),
      ));
      setDrafts((current) => ({
        ...current,
        [created.id]: {
          nameAr: created.nameAr,
          referencePrice: created.areaReferencePriceEgp?.toString() ?? "",
        },
      }));
      setNotice("تمت إضافة المنطقة. لم يُنشأ لها سعر مشوار تلقائي.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إضافة المنطقة.");
    } finally {
      setIsCreating(false);
    }
  }

  async function saveArea(area: ManagedArea) {
    const draft = drafts[area.id];
    if (!draft?.nameAr.trim()) {
      setError("اسم المنطقة مطلوب.");
      return;
    }
    const price = parseReferencePrice(draft.referencePrice);
    if (price === undefined) {
      setError("أدخل سعرًا مرجعيًا صحيحًا أو اترك الحقل فارغًا.");
      return;
    }

    setBusyAreaId(area.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/areas/manage/${area.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameAr: draft.nameAr, areaReferencePriceEgp: price }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const updated: unknown = await response.json();
      if (!isManagedArea(updated)) throw new Error("استجابة تحديث المنطقة غير صالحة.");
      setNotice(`تم تحديث بيانات منطقة ${updated.nameAr}. أسعار أزواج المناطق لا تتغير تلقائيًا.`);
      setAreas((current) => current.map((item) => item.id === updated.id ? updated : item));
      setDrafts((current) => ({
        ...current,
        [updated.id]: {
          nameAr: updated.nameAr,
          referencePrice: updated.areaReferencePriceEgp?.toString() ?? "",
        },
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تعديل المنطقة.");
    } finally {
      setBusyAreaId(null);
    }
  }

  async function setAreaActive(area: ManagedArea) {
    const nextActive = !area.isActive;
    const prompt = nextActive
      ? `إعادة تفعيل منطقة ${area.nameAr} لقائمة العملاء؟`
      : `تعطيل منطقة ${area.nameAr} من قائمة العملاء؟ ستبقى الطلبات والأسعار القديمة محفوظة.`;
    if (!window.confirm(prompt)) return;

    setBusyAreaId(area.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/areas/manage/${area.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const updated: unknown = await response.json();
      if (!isManagedArea(updated)) throw new Error("استجابة تحديث حالة المنطقة غير صالحة.");
      setAreas((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(nextActive ? "تمت إعادة تفعيل المنطقة." : "تم تعطيل المنطقة دون حذف بياناتها القديمة.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تغيير حالة المنطقة.");
    } finally {
      setBusyAreaId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-6xl">
        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-teal-100">لوحة الإدارة</p>
              <h1 className="mt-2 text-2xl font-extrabold">إدارة مناطق السويس</h1>
            </div>
            <nav className="flex flex-wrap gap-2">
              <Link href="/admin" className="rounded-xl border border-white/40 px-4 py-3 text-sm font-bold">الرئيسية</Link>
              <Link href="/admin/areas" className="rounded-xl border border-white/40 px-4 py-3 text-sm font-bold">إحداثيات المناطق</Link>
              <Link href="/admin/fares" className="rounded-xl border border-white/40 px-4 py-3 text-sm font-bold">أسعار المشاوير</Link>
            </nav>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-teal-50">
            تعطيل المنطقة يزيلها من خيارات العميل مع الاحتفاظ بالطلبات والأسعار السابقة. تعديل السعر المرجعي لا يغيّر سعر أي مشوار.
          </p>
        </header>

        {error ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p> : null}
        {notice ? <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p> : null}

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">إضافة منطقة</h2>
          <form onSubmit={createArea} className="mt-4 grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-bold text-slate-800">
              اسم المنطقة
              <input required minLength={2} maxLength={100} value={newName} onChange={(event) => setNewName(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal" />
            </label>
            <label className="text-sm font-bold text-slate-800">
              السعر المرجعي (اختياري)
              <input type="number" min="1" max="1000000" step="1" value={newReferencePrice} onChange={(event) => setNewReferencePrice(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal" />
            </label>
            <button type="submit" disabled={isCreating} className="min-h-12 self-end rounded-xl bg-teal-700 px-5 font-bold text-white hover:bg-teal-800 disabled:bg-slate-300">
              {isCreating ? "جارٍ الإضافة..." : "إضافة المنطقة"}
            </button>
          </form>
        </section>

        <section className="mt-6">
          <h2 className="text-xl font-bold text-slate-900">المناطق المسجلة ({areas.length})</h2>
          {areas.length === 0 ? <p className="mt-4 rounded-xl bg-white p-5 text-center text-slate-600">لا توجد مناطق مسجلة.</p> : null}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {areas.map((area) => {
              const draft = drafts[area.id] ?? { nameAr: area.nameAr, referencePrice: "" };
              return (
                <article key={area.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-bold text-slate-900">{area.nameAr}</h3>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${area.isActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                      {area.isActive ? "نشطة" : "معطلة"}
                    </span>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-semibold text-slate-700">
                      الاسم
                      <input value={draft.nameAr} maxLength={100} onChange={(event) => setDrafts((current) => ({ ...current, [area.id]: { ...draft, nameAr: event.target.value } }))} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 font-normal" />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">
                      السعر المرجعي
                      <input type="number" min="1" max="1000000" step="1" value={draft.referencePrice} onChange={(event) => setDrafts((current) => ({ ...current, [area.id]: { ...draft, referencePrice: event.target.value } }))} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 font-normal" />
                    </label>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busyAreaId !== null} onClick={() => void saveArea(area)} className="min-h-10 rounded-lg bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800 disabled:bg-slate-300">
                      {busyAreaId === area.id ? "جارٍ الحفظ..." : "حفظ البيانات"}
                    </button>
                    <button type="button" disabled={busyAreaId !== null} onClick={() => void setAreaActive(area)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                      {area.isActive ? "تعطيل المنطقة" : "إعادة التفعيل"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
