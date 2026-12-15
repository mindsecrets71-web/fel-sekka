"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, LoaderCircle, MapPinned } from "lucide-react";

export type CourierLocation = {
  courierId: string;
  username: string;
  orderId: string;
  orderNumber: string;
  lat: number;
  lng: number;
  updatedAt: string;
};

const CourierMapView = dynamic(() => import("./courier-map-view"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[70vh] items-center justify-center rounded-3xl bg-slate-100 text-slate-600">
      <LoaderCircle aria-hidden="true" className="h-6 w-6 animate-spin" />
      <span className="mr-2 font-bold">جارٍ تحميل الخريطة...</span>
    </div>
  ),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseLocations(value: unknown): CourierLocation[] | null {
  if (!isRecord(value) || !Array.isArray(value.locations)) return null;
  const locations: CourierLocation[] = [];
  for (const item of value.locations) {
    if (
      !isRecord(item) ||
      typeof item.courierId !== "string" ||
      typeof item.username !== "string" ||
      typeof item.orderId !== "string" ||
      typeof item.orderNumber !== "string" ||
      typeof item.lat !== "number" ||
      typeof item.lng !== "number" ||
      typeof item.updatedAt !== "string" ||
      !Number.isFinite(item.lat) ||
      !Number.isFinite(item.lng) ||
      !Number.isFinite(Date.parse(item.updatedAt))
    ) {
      return null;
    }
    locations.push({
      courierId: item.courierId,
      username: item.username,
      orderId: item.orderId,
      orderNumber: item.orderNumber,
      lat: item.lat,
      lng: item.lng,
      updatedAt: item.updatedAt,
    });
  }
  return locations;
}

function formatAge(updatedAt: string, now: number) {
  const seconds = Math.max(0, Math.floor((now - Date.parse(updatedAt)) / 1000));
  if (seconds < 60) return `قبل ${seconds.toLocaleString("ar-EG")} ثانية`;
  const minutes = Math.floor(seconds / 60);
  return `قبل ${minutes.toLocaleString("ar-EG")} دقيقة`;
}

export default function CourierMapClient() {
  const [locations, setLocations] = useState<CourierLocation[]>([]);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [lastRefreshAt, setLastRefreshAt] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;

    async function refreshLocations() {
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;
      try {
        const response = await fetch("/api/admin/couriers/locations", {
          cache: "no-store",
          signal: requestController.signal,
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            isRecord(body) && typeof body.error === "string"
              ? body.error
              : "تعذر تحميل مواقع المندوبين.",
          );
        }
        const parsed = parseLocations(body);
        if (!parsed) throw new Error("بيانات مواقع المندوبين غير صالحة.");
        if (active) {
          setLocations(parsed);
          setLastRefreshAt(Date.now());
          setError("");
        }
      } catch (refreshError) {
        if (active && !requestController.signal.aborted) {
          setError(
            refreshError instanceof Error
              ? refreshError.message
              : "تعذر تحميل مواقع المندوبين.",
          );
        }
      }
    }

    void refreshLocations();
    const intervalId = window.setInterval(() => void refreshLocations(), 20_000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/admin/couriers"
          className="mb-5 inline-flex min-h-10 items-center gap-2 text-sm font-bold text-teal-800 hover:text-teal-950"
        >
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
          إدارة المندوبين
        </Link>

        <header className="rounded-3xl bg-gradient-to-l from-teal-950 via-teal-800 to-emerald-700 p-6 text-white shadow-lg sm:p-8">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
            <MapPinned aria-hidden="true" className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-3xl font-black">خريطة المندوبين النشطين</h1>
          <p className="mt-2 text-sm leading-7 text-teal-50">
            تُحدّث المواقع تلقائيًا كل 20 ثانية خلال الطلب النشط.
          </p>
          <p role="status" className="mt-3 text-xs font-semibold text-teal-100">
            {lastRefreshAt === null
              ? "جارٍ تحميل المواقع..."
              : `آخر تحديث: قبل ${Math.max(0, Math.floor((now - lastRefreshAt) / 1000)).toLocaleString("ar-EG")} ثانية`}
          </p>
        </header>

        {error ? (
          <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
            {error}
          </p>
        ) : null}

        <section className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white p-2 shadow-sm">
          <CourierMapView
            locations={locations}
            formatAge={(updatedAt) => formatAge(updatedAt, now)}
          />
        </section>
      </div>
    </main>
  );
}
