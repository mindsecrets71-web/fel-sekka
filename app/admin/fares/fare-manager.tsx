"use client";

import { useState, type FormEvent } from "react";
import {
  deletePricingRoute,
  loadPricingData,
  savePricingRoute,
  type PricingData,
  type PricingRoute,
} from "./pricingData";

function formatPrice(price: number) {
  return `${new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(price)} جنيه`;
}

function hasSamePair(
  route: PricingRoute,
  firstAreaId: number,
  secondAreaId: number,
) {
  return (
    (route.fromAreaId === firstAreaId && route.toAreaId === secondAreaId) ||
    (route.fromAreaId === secondAreaId && route.toAreaId === firstAreaId)
  );
}

export default function PricingManager({ initialData }: { initialData: PricingData }) {
  const [data, setData] = useState(initialData);
  const [pickupArea, setPickupArea] = useState("");
  const [dropoffArea, setDropoffArea] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [editingFareId, setEditingFareId] = useState<number | null>(null);
  const [editingPrice, setEditingPrice] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingFareId, setDeletingFareId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const activeRoutes = data.routes.filter((route) => route.isActive);

  async function addRoute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setStatusMessage("");

    const pickup = data.areas.find((area) => area.nameAr === pickupArea.trim());
    const dropoff = data.areas.find((area) => area.nameAr === dropoffArea.trim());
    const parsedPrice = Number(newPrice);

    if (!pickup || !dropoff) {
      setErrorMessage("اختر منطقتي الاستلام والتسليم من القائمة.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorMessage("أدخل سعرًا أكبر من صفر.");
      return;
    }
    if (
      data.routes.some(
        (route) => route.isActive && hasSamePair(route, pickup.id, dropoff.id),
      )
    ) {
      setErrorMessage("هذا المشوار مسجل بالفعل. استخدم زر تعديل لتغيير سعره.");
      return;
    }

    setIsSaving(true);
    try {
      await savePricingRoute(pickup.id, dropoff.id, newPrice.trim());
      setData(await loadPricingData());
      setPickupArea("");
      setDropoffArea("");
      setNewPrice("");
      setStatusMessage("تمت إضافة المشوار.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر إضافة المشوار.");
    } finally {
      setIsSaving(false);
    }
  }

  function beginEdit(route: PricingRoute) {
    setErrorMessage("");
    setStatusMessage("");
    setEditingFareId(route.id);
    setEditingPrice(String(route.price));
  }

  async function saveEdit(route: PricingRoute) {
    setErrorMessage("");
    setStatusMessage("");
    const parsedPrice = Number(editingPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorMessage("أدخل سعرًا أكبر من صفر.");
      return;
    }

    setIsSaving(true);
    try {
      await savePricingRoute(route.fromAreaId, route.toAreaId, editingPrice.trim());
      setData(await loadPricingData());
      setEditingFareId(null);
      setEditingPrice("");
      setStatusMessage("تم حفظ السعر.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر حفظ السعر.");
    } finally {
      setIsSaving(false);
    }
  }

  async function removeRoute(route: PricingRoute) {
    if (
      !window.confirm(
        `حذف سعر المشوار بين ${route.from} و${route.to}؟`,
      )
    ) {
      return;
    }

    setErrorMessage("");
    setStatusMessage("");
    setDeletingFareId(route.id);
    try {
      await deletePricingRoute(route.id);
      setData(await loadPricingData());
      setStatusMessage("تم حذف سعر المشوار.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر حذف سعر المشوار.");
    } finally {
      setDeletingFareId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-6" dir="rtl">
      <div className="mx-auto max-w-5xl">
        <h1 className="mb-5 text-2xl font-extrabold text-teal-900">إدارة أسعار المشاوير</h1>

        {errorMessage ? (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
            {errorMessage}
          </p>
        ) : null}
        {statusMessage ? (
          <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
            {statusMessage}
          </p>
        ) : null}

        {editingFareId === null ? (
          <form
            onSubmit={addRoute}
            className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_1fr_10rem_auto]"
          >
            <label className="text-sm font-semibold">
              منطقة الاستلام
              <select
                value={pickupArea}
                onChange={(event) => setPickupArea(event.target.value)}
                required
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 font-normal"
              >
                <option value="">اختر منطقة الاستلام</option>
                {data.areas.map((area) => (
                  <option key={area.id} value={area.nameAr}>{area.nameAr}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              منطقة التسليم
              <select
                value={dropoffArea}
                onChange={(event) => setDropoffArea(event.target.value)}
                required
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 font-normal"
              >
                <option value="">اختر منطقة التسليم</option>
                {data.areas.map((area) => (
                  <option key={area.id} value={area.nameAr}>{area.nameAr}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              السعر (جنيه)
              <input
                type="number"
                min="0.01"
                max="99999999"
                step="0.01"
                inputMode="decimal"
                value={newPrice}
                onChange={(event) => setNewPrice(event.target.value)}
                required
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-11 self-end rounded-lg bg-teal-700 px-4 text-sm font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? "جارٍ الحفظ..." : "إضافة سعر جديد"}
            </button>
          </form>
        ) : null}

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-right text-sm">
            <thead className="bg-slate-100 text-slate-800">
              <tr>
                <th scope="col" className="px-4 py-3 font-bold">منطقة الاستلام</th>
                <th scope="col" className="px-4 py-3 font-bold">منطقة التسليم</th>
                <th scope="col" className="px-4 py-3 font-bold">السعر</th>
                <th scope="col" className="px-4 py-3 font-bold">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {activeRoutes.map((route) => {
                const isEditing = editingFareId === route.id;
                return (
                  <tr key={route.id} className="border-t border-slate-200">
                    <td className="px-4 py-3">{route.from}</td>
                    <td className="px-4 py-3">{route.to}</td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0.01"
                          max="99999999"
                          step="0.01"
                          inputMode="decimal"
                          value={editingPrice}
                          onChange={(event) => setEditingPrice(event.target.value)}
                          aria-label="السعر الجديد"
                          className="min-h-10 w-32 rounded-lg border border-slate-300 px-2"
                        />
                      ) : (
                        <span className="font-bold text-teal-700">
                          {formatPrice(route.price)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void saveEdit(route)}
                              disabled={isSaving}
                              className="rounded-md bg-teal-700 px-3 py-2 font-bold text-white disabled:opacity-60"
                            >
                              {isSaving ? "جارٍ الحفظ..." : "حفظ"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFareId(null);
                                setEditingPrice("");
                              }}
                              disabled={isSaving}
                              className="rounded-md bg-slate-200 px-3 py-2 font-bold text-slate-800 disabled:opacity-60"
                            >
                              إلغاء
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => beginEdit(route)}
                              disabled={deletingFareId !== null}
                              className="rounded-md bg-amber-100 px-3 py-2 font-bold text-amber-900 disabled:opacity-60"
                            >
                              تعديل
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeRoute(route)}
                              disabled={deletingFareId !== null}
                              className="rounded-md bg-red-100 px-3 py-2 font-bold text-red-800 disabled:opacity-60"
                            >
                              {deletingFareId === route.id ? "جارٍ الحذف..." : "حذف"}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {activeRoutes.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    لا توجد أسعار مسجلة.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
