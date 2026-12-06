"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { canonicalizeAreaPair } from "@/lib/area-fare-pairs";

type Area = { id: number; nameAr: string };
type ReferenceArea = Area & { isActive: boolean; areaReferencePriceEgp: number };
type RevisionStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUPERSEDED";
type Revision = {
  id: number;
  priceEgp: string;
  status: RevisionStatus;
  proposalReason: string | null;
  proposedBy: { email: string };
  reviewedBy: { email: string } | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
};
type Fare = {
  id: number;
  lowerAreaId: number;
  upperAreaId: number;
  currentPriceEgp: string | null;
  lowerArea: Area;
  upperArea: Area;
  revisions: Revision[];
};
type Data = { areas: Area[]; referenceAreas: ReferenceArea[]; fares: Fare[] };
type AreaPair = { key: string; first: Area; second: Area };

const statusLabels: Record<RevisionStatus, string> = {
  PENDING: "بانتظار الاعتماد",
  APPROVED: "معتمد",
  REJECTED: "مرفوض",
  SUPERSEDED: "استُبدل بمراجعة أحدث",
};

function isArea(value: unknown): value is Area {
  if (typeof value !== "object" || value === null) return false;
  const area = value as Record<string, unknown>;
  return typeof area.id === "number" && typeof area.nameAr === "string";
}

function isReferenceArea(value: unknown): value is ReferenceArea {
  if (!isArea(value)) return false;
  const area = value as Record<string, unknown>;
  return typeof area.isActive === "boolean" && typeof area.areaReferencePriceEgp === "number";
}

function isRevision(value: unknown): value is Revision {
  if (typeof value !== "object" || value === null) return false;
  const revision = value as Record<string, unknown>;
  return (
    typeof revision.id === "number" &&
    typeof revision.priceEgp === "string" &&
    (revision.status === "PENDING" ||
      revision.status === "APPROVED" ||
      revision.status === "REJECTED" ||
      revision.status === "SUPERSEDED") &&
    (revision.proposalReason === null || typeof revision.proposalReason === "string") &&
    typeof revision.createdAt === "string" &&
    (revision.reviewedAt === null || typeof revision.reviewedAt === "string") &&
    (revision.reviewNote === null || typeof revision.reviewNote === "string") &&
    typeof revision.proposedBy === "object" &&
    revision.proposedBy !== null &&
    "email" in revision.proposedBy &&
    typeof revision.proposedBy.email === "string" &&
    (revision.reviewedBy === null ||
      (typeof revision.reviewedBy === "object" &&
        revision.reviewedBy !== null &&
        "email" in revision.reviewedBy &&
        typeof revision.reviewedBy.email === "string"))
  );
}

function isFare(value: unknown): value is Fare {
  if (typeof value !== "object" || value === null) return false;
  const fare = value as Record<string, unknown>;
  return (
    typeof fare.id === "number" &&
    typeof fare.lowerAreaId === "number" &&
    typeof fare.upperAreaId === "number" &&
    (fare.currentPriceEgp === null || typeof fare.currentPriceEgp === "string") &&
    isArea(fare.lowerArea) &&
    isArea(fare.upperArea) &&
    Array.isArray(fare.revisions) &&
    fare.revisions.every(isRevision)
  );
}

function isData(value: unknown): value is Data {
  if (typeof value !== "object" || value === null) return false;
  const data = value as Record<string, unknown>;
  return (
    Array.isArray(data.areas) &&
    data.areas.every(isArea) &&
    Array.isArray(data.referenceAreas) &&
    data.referenceAreas.every(isReferenceArea) &&
    Array.isArray(data.fares) &&
    data.fares.every(isFare)
  );
}

async function readError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return fallback;
}

function formatPrice(value: string) {
  return `${new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(Number(value))} جنيه`;
}

export default function AreaFareManager({ initialData }: { initialData: Data }) {
  const [data, setData] = useState<Data>(initialData);
  const [firstAreaId, setFirstAreaId] = useState("");
  const [secondAreaId, setSecondAreaId] = useState("");
  const [firstSearch, setFirstSearch] = useState("");
  const [secondSearch, setSecondSearch] = useState("");
  const [priceEgp, setPriceEgp] = useState("");
  const [proposalReason, setProposalReason] = useState("");
  const [fareSearch, setFareSearch] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyRevisionId, setBusyRevisionId] = useState<number | null>(null);
  const [busyFareId, setBusyFareId] = useState<number | null>(null);
  const [referencePriceDrafts, setReferencePriceDrafts] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      initialData.referenceAreas.map((area) => [area.id, String(area.areaReferencePriceEgp)]),
    ),
  );
  const [busyReferenceAreaId, setBusyReferenceAreaId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  async function loadData() {
    setIsLoading(true);
    try {
      const response = await fetch("/api/admin/fares", { cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response, "تعذر تحميل الأسعار."));
      const payload: unknown = await response.json();
      if (!isData(payload)) throw new Error("استجابة أسعار المشاوير غير صالحة.");
      setData(payload);
      setReferencePriceDrafts(
        Object.fromEntries(
          payload.referenceAreas.map((area) => [area.id, String(area.areaReferencePriceEgp)]),
        ),
      );
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر تحميل الأسعار.");
    } finally {
      setIsLoading(false);
    }
  }

  async function saveReferencePrice(area: ReferenceArea) {
    const rawPrice = referencePriceDrafts[area.id] ?? String(area.areaReferencePriceEgp);
    const price = Number(rawPrice);
    if (!Number.isSafeInteger(price) || price < 1 || price > 1_000_000) {
      setErrorMessage("أدخل سعرًا صحيحًا من 1 إلى 1,000,000 جنيه.");
      return;
    }

    setBusyReferenceAreaId(area.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await fetch(`/api/admin/areas/${area.id}/reference-price`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ areaReferencePriceEgp: price }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, "تعذر حفظ السعر المرجعي للمنطقة."));
      }

      const updated: unknown = await response.json();
      if (!isReferenceArea(updated)) throw new Error("استجابة تحديث السعر المرجعي غير صالحة.");
      setData((current) => ({
        ...current,
        referenceAreas: current.referenceAreas.map((item) => (item.id === area.id ? updated : item)),
      }));
      setReferencePriceDrafts((current) => ({ ...current, [area.id]: String(updated.areaReferencePriceEgp) }));
      setStatusMessage(`تم تحديث السعر المرجعي لمنطقة ${updated.nameAr}. سيظهر للعميل عند تحديث قائمة المناطق.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر حفظ السعر المرجعي للمنطقة.");
    } finally {
      setBusyReferenceAreaId(null);
    }
  }

  const visibleFares = useMemo(() => {
    const query = fareSearch.trim().toLocaleLowerCase("ar");
    if (!query) return data.fares;
    return data.fares.filter((fare) =>
      `${fare.lowerArea.nameAr} ${fare.upperArea.nameAr}`.toLocaleLowerCase("ar").includes(query),
    );
  }, [data.fares, fareSearch]);

  const unpricedPairs = useMemo(() => {
    const pricedPairKeys = new Set(
      data.fares
        .filter((fare) => fare.currentPriceEgp !== null)
        .map((fare) => `${fare.lowerAreaId}:${fare.upperAreaId}`),
    );
    const pairs: AreaPair[] = [];

    for (let firstIndex = 0; firstIndex < data.areas.length; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < data.areas.length; secondIndex += 1) {
        const first = data.areas[firstIndex];
        const second = data.areas[secondIndex];
        const canonicalPair = canonicalizeAreaPair(first.id, second.id);
        const key = `${canonicalPair.lowerAreaId}:${canonicalPair.upperAreaId}`;
        if (!pricedPairKeys.has(key)) pairs.push({ key, first, second });
      }
    }

    return pairs;
  }, [data.areas, data.fares]);

  const visibleUnpricedPairs = useMemo(() => {
    const query = fareSearch.trim().toLocaleLowerCase("ar");
    if (!query) return unpricedPairs;
    return unpricedPairs.filter((pair) =>
      `${pair.first.nameAr} ${pair.second.nameAr}`.toLocaleLowerCase("ar").includes(query),
    );
  }, [fareSearch, unpricedPairs]);

  const selectedFare = useMemo(() => {
    if (!firstAreaId || !secondAreaId) return null;
    const pair = canonicalizeAreaPair(Number(firstAreaId), Number(secondAreaId));
    return (
      data.fares.find(
        (fare) =>
          fare.lowerAreaId === pair.lowerAreaId && fare.upperAreaId === pair.upperAreaId,
      ) ?? null
    );
  }, [data.fares, firstAreaId, secondAreaId]);

  function updateAreaSearch(which: "first" | "second", value: string) {
    const match = data.areas.find((area) => area.nameAr === value);
    if (which === "first") {
      setFirstSearch(value);
      setFirstAreaId(match ? String(match.id) : "");
    } else {
      setSecondSearch(value);
      setSecondAreaId(match ? String(match.id) : "");
    }
    setStatusMessage("");
  }

  async function saveAndApproveFare(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setStatusMessage("");
    if (!firstAreaId || !secondAreaId) {
      setErrorMessage("اختر منطقتي الاستلام والتسليم من النتائج.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/admin/fares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstAreaId: Number(firstAreaId),
          secondAreaId: Number(secondAreaId),
          priceEgp: priceEgp.trim(),
          proposalReason: proposalReason.trim() || undefined,
        }),
      });
      if (!response.ok) throw new Error(await readError(response, "تعذر حفظ سعر المشوار."));
      setStatusMessage("تم حفظ السعر واعتماده، وسيُستخدم في الاتجاهين.");
      setPriceEgp("");
      setProposalReason("");
      await loadData();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر حفظ سعر المشوار.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function editFare(fare: Fare) {
    setFirstAreaId(String(fare.lowerAreaId));
    setSecondAreaId(String(fare.upperAreaId));
    setFirstSearch(fare.lowerArea.nameAr);
    setSecondSearch(fare.upperArea.nameAr);
    setPriceEgp(fare.currentPriceEgp ?? "");
    setProposalReason("");
    setErrorMessage("");
    setStatusMessage(`تم تحميل سعر ${fare.lowerArea.nameAr} ↔ ${fare.upperArea.nameAr} للتعديل.`);
    document.getElementById("fare-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function removeFare(fare: Fare) {
    if (fare.currentPriceEgp === null) return;
    if (
      !window.confirm(
        `إلغاء السعر المعتمد بين ${fare.lowerArea.nameAr} و${fare.upperArea.nameAr}؟ سيبقى سجل المراجعات محفوظًا.`,
      )
    ) {
      return;
    }

    setBusyFareId(fare.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await fetch("/api/admin/fares", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fareId: fare.id }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, "تعذر إلغاء سعر المشوار."));
      }
      setStatusMessage(
        `تم إلغاء السعر المعتمد بين ${fare.lowerArea.nameAr} و${fare.upperArea.nameAr} مع الحفاظ على سجل المراجعات.`,
      );
      await loadData();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر إلغاء سعر المشوار.");
    } finally {
      setBusyFareId(null);
    }
  }

  async function reviewRevision(revision: Revision, action: "approve" | "reject") {
    const label = action === "approve" ? "اعتماد هذا السعر؟" : "رفض هذا المقترح؟";
    if (!window.confirm(label)) return;

    setBusyRevisionId(revision.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await fetch(`/api/admin/fares/${revision.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: action === "reject" ? JSON.stringify({}) : undefined,
      });
      if (!response.ok) throw new Error(await readError(response, "تعذرت مراجعة السعر."));
      setStatusMessage(action === "approve" ? "تم اعتماد السعر." : "تم رفض المقترح.");
      await loadData();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذرت مراجعة السعر.");
    } finally {
      setBusyRevisionId(null);
    }
  }

  const firstAreaOptions = data.areas.filter((area) =>
    area.nameAr.toLocaleLowerCase("ar").includes(firstSearch.trim().toLocaleLowerCase("ar")),
  );
  const secondAreaOptions = data.areas.filter((area) =>
    area.nameAr.toLocaleLowerCase("ar").includes(secondSearch.trim().toLocaleLowerCase("ar")),
  );

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-6xl">
        <header className="rounded-3xl bg-gradient-to-l from-teal-900 to-teal-700 p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-teal-100">لوحة الإدارة · محافظة السويس</p>
              <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">إدارة أسعار المشاوير</h1>
            </div>
            <nav className="flex flex-wrap gap-2">
              <Link
                href="/admin"
                className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                لوحة الإدارة
              </Link>
              <Link
                href="/admin/orders"
                className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                إدارة الطلبات
              </Link>
              <Link
                href="/admin/areas"
                className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                مراجعة المناطق
              </Link>
              <Link
                href="/admin/feedback"
                className="inline-flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                الشكاوى والمقترحات
              </Link>
            </nav>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-teal-50 sm:text-base">
            كل زوج مناطق له سجل واحد بغض النظر عن ترتيب الاختيار. السعر الذي تحفظه يُعتمد مباشرة ويُسجّل باسم المشرف.
          </p>
        </header>

        <section className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-950">
          أسعار المناطق المرجعية منفصلة عن هذه الأسعار. لا تُنشأ أسعار تلقائية، ولا يوجد سعر افتراضي للمشوار داخل المنطقة نفسها.
        </section>

        <details open className="mt-5 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <summary className="cursor-pointer px-5 py-4 font-bold text-slate-900">
            الأسعار المرجعية للمناطق ({data.referenceAreas.length})
          </summary>
          <div className="border-t border-slate-200 p-5">
            <p className="mb-4 text-sm leading-6 text-slate-600">
              هذه أسعار مرجعية للمنطقة فقط، ولا تُستخدم كسعر للمشوار بين منطقتين.
            </p>
            <div className="max-h-96 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-right text-sm">
                <thead className="sticky top-0 bg-slate-100 text-slate-700">
                  <tr>
                    <th scope="col" className="px-4 py-3">المنطقة</th>
                    <th scope="col" className="px-4 py-3">السعر المرجعي (جنيه)</th>
                    <th scope="col" className="px-4 py-3">حفظ</th>
                    <th scope="col" className="px-4 py-3">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {data.referenceAreas.map((area) => (
                    <tr key={area.id} className="border-t border-slate-100">
                      <th scope="row" className="px-4 py-3 font-medium text-slate-900">{area.nameAr}</th>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="1"
                          max="1000000"
                          step="1"
                          inputMode="numeric"
                          aria-label={`السعر المرجعي لمنطقة ${area.nameAr}`}
                          value={referencePriceDrafts[area.id] ?? String(area.areaReferencePriceEgp)}
                          onChange={(event) =>
                            setReferencePriceDrafts((current) => ({
                              ...current,
                              [area.id]: event.target.value,
                            }))
                          }
                          disabled={busyReferenceAreaId !== null}
                          className="min-h-10 w-28 rounded-lg border border-slate-300 px-2"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => void saveReferencePrice(area)}
                          disabled={
                            busyReferenceAreaId !== null ||
                            Number(referencePriceDrafts[area.id]) === area.areaReferencePriceEgp
                          }
                          className="min-h-10 rounded-lg bg-teal-700 px-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          {busyReferenceAreaId === area.id ? "جارٍ..." : "حفظ"}
                        </button>
                      </td>
                      <td className="px-4 py-3">{area.isActive ? "نشطة" : "غير نشطة"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>

        {errorMessage ? (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {errorMessage}
          </p>
        ) : null}
        {statusMessage ? (
          <p role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            {statusMessage}
          </p>
        ) : null}

        <section id="fare-editor" className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">إضافة سعر مشوار أو تعديله</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            أدخل سعر المشوار لهذا الزوج؛ يُعتمد فور الحفظ بعد التحقق، ويظل السعر المرجعي للمنطقة منفصلًا.
          </p>
          <form onSubmit={saveAndApproveFare} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              منطقة الاستلام
              <input
                list="fare-first-area-options"
                value={firstSearch}
                onChange={(event) => updateAreaSearch("first", event.target.value)}
                placeholder="ابحث باسم المنطقة"
                autoComplete="off"
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
              />
              <datalist id="fare-first-area-options">
                {firstAreaOptions.map((area) => <option key={area.id} value={area.nameAr} />)}
              </datalist>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              منطقة التسليم
              <input
                list="fare-second-area-options"
                value={secondSearch}
                onChange={(event) => updateAreaSearch("second", event.target.value)}
                placeholder="ابحث باسم المنطقة"
                autoComplete="off"
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
              />
              <datalist id="fare-second-area-options">
                {secondAreaOptions.map((area) => <option key={area.id} value={area.nameAr} />)}
              </datalist>
            </label>

            {firstAreaId && secondAreaId ? (
              <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900 sm:col-span-2">
                السعر المعتمد لهذا الزوج بأي ترتيب:{" "}
                <strong>
                  {!selectedFare || selectedFare.currentPriceEgp === null
                    ? "لا يوجد سعر معتمد"
                    : formatPrice(selectedFare.currentPriceEgp)}
                </strong>
              </p>
            ) : null}

            <label className="text-sm font-semibold text-slate-700">
              سعر المشوار (جنيه)
              <input
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={priceEgp}
                onChange={(event) => setPriceEgp(event.target.value)}
                placeholder="أدخل السعر يدويًا"
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              ملاحظة (اختياري)
              <input
                type="text"
                maxLength={500}
                value={proposalReason}
                onChange={(event) => setProposalReason(event.target.value)}
                placeholder="ملاحظة (اختياري)"
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={isSubmitting || !firstAreaId || !secondAreaId || !priceEgp}
              className="min-h-12 rounded-xl bg-teal-700 px-5 font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300 sm:col-span-2"
            >
              {isSubmitting ? "جارٍ الحفظ..." : "حفظ واعتماد السعر"}
            </button>
          </form>
        </section>

        <section className="mt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900">الأزواج والأسعار المسجلة</h2>
              <p className="mt-1 text-sm text-slate-600">
                يظهر كل زوج مرة واحدة؛ الطلبات القديمة والأسعار المرجعية لا تتأثر.
              </p>
            </div>
            <input
              type="search"
              value={fareSearch}
              onChange={(event) => setFareSearch(event.target.value)}
              placeholder="ابحث باسم إحدى المنطقتين"
              aria-label="ابحث عن سعر حسب اسم المنطقة"
              className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 sm:max-w-sm"
            />
          </div>

          {isLoading ? (
            <p className="mt-5 rounded-xl bg-white p-5 text-center text-slate-600">جارٍ تحميل الأسعار...</p>
          ) : visibleFares.length === 0 ? (
            <p className="mt-5 rounded-xl border border-slate-200 bg-white p-5 text-center text-slate-600">
              لا توجد أسعار مسجلة لهذا البحث. لم تُنشأ أسعار تلقائية.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {visibleFares.map((fare) => (
                <article key={fare.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="font-bold text-slate-900">
                      {fare.lowerArea.nameAr} ↔ {fare.upperArea.nameAr}
                    </h3>
                    <span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-bold text-teal-900">
                      {fare.currentPriceEgp === null ? "لا يوجد سعر معتمد" : formatPrice(fare.currentPriceEgp)}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => editFare(fare)}
                      className="min-h-10 rounded-lg border border-teal-700 px-3 text-sm font-bold text-teal-800 hover:bg-teal-50"
                    >
                      تعديل السعر
                    </button>
                    {fare.currentPriceEgp !== null ? (
                      <button
                        type="button"
                        disabled={busyFareId !== null}
                        onClick={() => void removeFare(fare)}
                        className="min-h-10 rounded-lg border border-red-300 px-3 text-sm font-bold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busyFareId === fare.id ? "جارٍ الإلغاء..." : "إلغاء السعر المعتمد"}
                      </button>
                    ) : null}
                  </div>
                  {fare.revisions.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">لا توجد مقترحات لهذا الزوج.</p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {fare.revisions.map((revision) => (
                        <li key={revision.id} className="rounded-xl border border-slate-200 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800">{formatPrice(revision.priceEgp)}</span>
                            <span className="text-xs font-semibold text-slate-600">
                              {statusLabels[revision.status]}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            اقترحه {revision.proposedBy.email} · {new Date(revision.createdAt).toLocaleString("ar-EG")}
                          </p>
                          {revision.proposalReason ? (
                            <p className="mt-2 text-sm text-slate-700">{revision.proposalReason}</p>
                          ) : null}
                          {revision.reviewedBy ? (
                            <p className="mt-1 text-xs text-slate-500">
                              راجعه {revision.reviewedBy.email}
                              {revision.reviewNote ? ` · ${revision.reviewNote}` : ""}
                            </p>
                          ) : null}
                          {revision.status === "PENDING" ? (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={busyRevisionId !== null}
                                onClick={() => void reviewRevision(revision, "approve")}
                                className="min-h-10 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:bg-slate-300"
                              >
                                {busyRevisionId === revision.id ? "جارٍ..." : "اعتماد"}
                              </button>
                              <button
                                type="button"
                                disabled={busyRevisionId !== null}
                                onClick={() => void reviewRevision(revision, "reject")}
                                className="min-h-10 rounded-lg border border-red-300 px-4 text-sm font-bold text-red-700 hover:bg-red-50 disabled:text-slate-400"
                              >
                                رفض
                              </button>
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-slate-900">الأزواج غير المسعّرة</h2>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-950">
              {visibleUnpricedPairs.length} زوج
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            هذه أزواج المناطق النشطة التي لا تملك سعرًا معتمدًا. استخدم البحث أعلاه لتصفيتها؛ لا يُنشأ سعر تلقائي.
          </p>
          {visibleUnpricedPairs.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-600">
              لا توجد أزواج غير مسعّرة تطابق البحث الحالي.
            </p>
          ) : (
            <ul
              aria-label="قائمة الأزواج غير المسعّرة"
              className="mt-4 max-h-[36rem] space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3"
            >
              {visibleUnpricedPairs.map((pair) => (
                <li
                  key={pair.key}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50/70 px-3 py-2"
                >
                  <span className="font-semibold text-slate-800">
                    {pair.first.nameAr} ↔ {pair.second.nameAr}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFirstAreaId(String(pair.first.id));
                      setFirstSearch(pair.first.nameAr);
                      setSecondAreaId(String(pair.second.id));
                      setSecondSearch(pair.second.nameAr);
                    }}
                    className="min-h-9 rounded-lg px-3 text-sm font-bold text-teal-800 underline decoration-teal-500 underline-offset-4 hover:bg-teal-100"
                  >
                    اختيار الزوج لإضافة سعر
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
