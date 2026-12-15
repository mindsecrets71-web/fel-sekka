"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowRight,
  CircleCheck,
  CirclePause,
  KeyRound,
  LoaderCircle,
  MapPinned,
  PackageCheck,
  Plus,
  Power,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import CourierStatsModal from "./courier-stats-modal";

type CourierItem = {
  id: string;
  username: string;
  fullName: string;
  isActive: boolean;
  isAvailable: boolean;
  lastSeenAt: string | null;
  deliveredToday: number;
  activeOrders: number;
};

type CourierSummary = {
  availableNow: number;
  unavailable: number;
  suspended: number;
  completedToday: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseCourier(value: unknown): CourierItem | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.username !== "string" ||
    typeof value.fullName !== "string" ||
    typeof value.isActive !== "boolean" ||
    typeof value.isAvailable !== "boolean" ||
    !(typeof value.lastSeenAt === "string" || value.lastSeenAt === null) ||
    typeof value.deliveredToday !== "number" ||
    !Number.isInteger(value.deliveredToday) ||
    typeof value.activeOrders !== "number" ||
    !Number.isInteger(value.activeOrders)
  ) {
    return null;
  }
  if (typeof value.lastSeenAt === "string" && !Number.isFinite(Date.parse(value.lastSeenAt))) {
    return null;
  }
  return {
    id: value.id,
    username: value.username,
    fullName: value.fullName,
    isActive: value.isActive,
    isAvailable: value.isAvailable,
    lastSeenAt: value.lastSeenAt,
    deliveredToday: value.deliveredToday,
    activeOrders: value.activeOrders,
  };
}

function parseCourierSummary(value: unknown): CourierSummary | null {
  if (
    !isRecord(value) ||
    typeof value.availableNow !== "number" ||
    !Number.isInteger(value.availableNow) ||
    typeof value.unavailable !== "number" ||
    !Number.isInteger(value.unavailable) ||
    typeof value.suspended !== "number" ||
    !Number.isInteger(value.suspended) ||
    typeof value.completedToday !== "number" ||
    !Number.isInteger(value.completedToday)
  ) {
    return null;
  }
  return {
    availableNow: value.availableNow,
    unavailable: value.unavailable,
    suspended: value.suspended,
    completedToday: value.completedToday,
  };
}

async function readError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  return isRecord(body) && typeof body.error === "string" ? body.error : fallback;
}

function formatLastSeen(lastSeenAt: string | null, now: number) {
  if (!lastSeenAt) return "لم يسجل ظهورًا بعد";
  const minutes = Math.max(0, Math.floor((now - Date.parse(lastSeenAt)) / 60_000));
  if (minutes === 0) return "منذ أقل من دقيقة";
  if (minutes < 60) return `منذ ${minutes.toLocaleString("ar-EG")} دقيقة`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `منذ ${hours.toLocaleString("ar-EG")} ساعة`;
  return `منذ ${Math.floor(hours / 24).toLocaleString("ar-EG")} يوم`;
}

function getCourierAvailabilityState(courier: CourierItem, now: number) {
  if (!courier.isActive) return "suspended";
  const lastSeenIsRecent =
    courier.lastSeenAt !== null &&
    now - Date.parse(courier.lastSeenAt) <= 15 * 60 * 1000;
  return courier.isAvailable && lastSeenIsRecent ? "available" : "unavailable";
}

function isStrongPassword(value: string) {
  return value.length >= 8 && /\p{L}/u.test(value) && /\d/.test(value);
}

export default function CourierManager() {
  const [couriers, setCouriers] = useState<CourierItem[]>([]);
  const [summary, setSummary] = useState<CourierSummary | null>(null);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyCourierId, setBusyCourierId] = useState<string | null>(null);
  const [statsCourier, setStatsCourier] = useState<CourierItem | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [createError, setCreateError] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const [resetCourier, setResetCourier] = useState<CourierItem | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  const loadCouriers = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    setPageError("");
    try {
      const response = await fetch("/api/admin/couriers", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(await readError(response, "تعذر تحميل بيانات المندوبين."));
      }
      const payload: unknown = await response.json();
      if (!isRecord(payload) || !Array.isArray(payload.couriers)) {
        throw new Error("استجابة بيانات المندوبين غير صالحة.");
      }
      const parsed = payload.couriers.map(parseCourier);
      if (parsed.some((courier) => courier === null)) {
        throw new Error("بيانات أحد المندوبين غير صالحة.");
      }
      setCouriers(parsed.filter((courier): courier is CourierItem => courier !== null));
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "تعذر تحميل بيانات المندوبين.");
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    setSummaryError("");
    try {
      const response = await fetch("/api/admin/couriers/summary", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(await readError(response, "تعذر تحميل ملخص المندوبين."));
      }
      const payload = parseCourierSummary(await response.json());
      if (!payload) throw new Error("استجابة ملخص المندوبين غير صالحة.");
      setSummary(payload);
    } catch (error) {
      setSummaryError(error instanceof Error ? error.message : "تعذر تحميل ملخص المندوبين.");
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadCouriers();
      void loadSummary();
    }, 0);
    const refreshInterval = window.setInterval(() => {
      void loadCouriers(false);
      void loadSummary();
      setNow(Date.now());
    }, 60_000);
    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(refreshInterval);
    };
  }, [loadCouriers, loadSummary]);

  async function createCourier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError("");
    if (!isStrongPassword(password)) {
      setCreateError("اجعل كلمة المرور 8 أحرف على الأقل، وتتضمن حرفًا ورقمًا.");
      return;
    }
    if (password !== confirmPassword) {
      setCreateError("كلمتا المرور غير متطابقتين.");
      return;
    }

    setIsCreating(true);
    try {
      const response = await fetch("/api/admin/couriers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          fullName: fullName.trim(),
          phone: phone.trim(),
          password,
        }),
      });
      if (!response.ok) {
        setCreateError(await readError(response, "تعذر إنشاء حساب المندوب."));
        return;
      }

      setIsCreateOpen(false);
      setUsername("");
      setFullName("");
      setPhone("");
      setPassword("");
      setConfirmPassword("");
      setNotice("تم إنشاء حساب المندوب، ويمكنه تسجيل الدخول الآن.");
      await Promise.all([loadCouriers(false), loadSummary()]);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "تعذر إنشاء حساب المندوب.");
    } finally {
      setIsCreating(false);
    }
  }

  async function updateCourier(courier: CourierItem, isActive: boolean) {
    setBusyCourierId(courier.id);
    setPageError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/couriers/${encodeURIComponent(courier.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, "تعذر تغيير حالة المندوب."));
      }
      setNotice(isActive ? "تم تفعيل حساب المندوب." : "تم إيقاف حساب المندوب.");
      await Promise.all([loadCouriers(false), loadSummary()]);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "تعذر تغيير حالة المندوب.");
    } finally {
      setBusyCourierId(null);
    }
  }

  async function resetCourierPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResetError("");
    if (!resetCourier) return;
    if (!isStrongPassword(newPassword)) {
      setResetError("اجعل كلمة المرور 8 أحرف على الأقل، وتتضمن حرفًا ورقمًا.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setResetError("كلمتا المرور غير متطابقتين.");
      return;
    }

    setIsResetting(true);
    try {
      const response = await fetch(
        `/api/admin/couriers/${encodeURIComponent(resetCourier.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: newPassword }),
        },
      );
      if (!response.ok) {
        setResetError(await readError(response, "تعذر إعادة تعيين كلمة المرور."));
        return;
      }
      setResetCourier(null);
      setNewPassword("");
      setConfirmNewPassword("");
      setNotice(`تم تحديث كلمة مرور ${resetCourier.username}.`);
    } catch (error) {
      setResetError(error instanceof Error ? error.message : "تعذر إعادة تعيين كلمة المرور.");
    } finally {
      setIsResetting(false);
    }
  }

  const filteredCouriers = couriers.filter((courier) =>
    `${courier.username} ${courier.fullName}`.toLocaleLowerCase("ar").includes(
      search.trim().toLocaleLowerCase("ar"),
    ),
  );

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/admin"
          className="mb-5 inline-flex min-h-10 items-center gap-2 text-sm font-bold text-teal-800 hover:text-teal-950"
        >
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
          لوحة الإدارة
        </Link>

        <header className="rounded-3xl bg-gradient-to-l from-teal-950 via-teal-800 to-emerald-700 p-6 text-white shadow-lg sm:p-8">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
            <ShieldCheck aria-hidden="true" className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-3xl font-black">إدارة المندوبين</h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-teal-50">
            أنشئ حسابات المندوبين، تابع نشاطهم، وتحكم في تفعيل الحسابات وكلمات المرور.
          </p>
          <Link
            href="/admin/couriers/map"
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-extrabold text-teal-900 hover:bg-teal-50"
          >
            <MapPinned aria-hidden="true" className="h-5 w-5" />
            خريطة المندوبين النشطين
          </Link>
        </header>

        <section className="mt-6">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-600">
            <Activity aria-hidden="true" className="h-4 w-4 text-teal-700" />
            ملخص التشغيل الحالي
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <article className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-500 sm:text-sm">متاحون الآن</p>
                <CircleCheck aria-hidden="true" className="h-5 w-5 text-emerald-700" />
              </div>
              <p className="mt-3 text-3xl font-black text-emerald-800">
                {summary?.availableNow.toLocaleString("ar-EG") ?? "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">نشطون وظهروا خلال آخر 15 دقيقة</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-500 sm:text-sm">غير متاحين</p>
                <CirclePause aria-hidden="true" className="h-5 w-5 text-slate-500" />
              </div>
              <p className="mt-3 text-3xl font-black text-slate-700">
                {summary?.unavailable.toLocaleString("ar-EG") ?? "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">حساباتهم مفعّلة لكن التوفر مغلق</p>
            </article>
            <article className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-500 sm:text-sm">حسابات موقوفة</p>
                <Power aria-hidden="true" className="h-5 w-5 text-red-600" />
              </div>
              <p className="mt-3 text-3xl font-black text-red-700">
                {summary?.suspended.toLocaleString("ar-EG") ?? "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">لا يمكنها تسجيل الدخول أو قبول الطلبات</p>
            </article>
            <article className="rounded-2xl border border-teal-100 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-500 sm:text-sm">توصيلات اليوم</p>
                <PackageCheck aria-hidden="true" className="h-5 w-5 text-teal-700" />
              </div>
              <p className="mt-3 text-3xl font-black text-teal-800">
                {summary?.completedToday.toLocaleString("ar-EG") ?? "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">إجمالي ما أكمله جميع المندوبين</p>
            </article>
          </div>
          {summaryError ? (
            <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">
              {summaryError}
            </p>
          ) : null}
        </section>

        {pageError ? (
          <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
            {pageError}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
            {notice}
          </p>
        ) : null}

        <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-extrabold">حسابات المندوبين</h2>
              <p className="mt-1 text-sm text-slate-500">
                {couriers.length} مندوب مسجل
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreateError("");
                setIsCreateOpen(true);
              }}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 font-extrabold text-white transition hover:bg-teal-800"
            >
              <Plus aria-hidden="true" className="h-5 w-5" />
              إنشاء مندوب جديد
            </button>
          </div>

          <label htmlFor="courier-search" className="relative mt-5 block">
            <span className="sr-only">ابحث باسم المندوب أو اسم المستخدم</span>
            <Search aria-hidden="true" className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              id="courier-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث باسم المندوب أو اسم المستخدم"
              className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pe-11 ps-4 outline-none transition focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-50"
            />
          </label>

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-slate-500">
              <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
              جارٍ تحميل المندوبين...
            </div>
          ) : filteredCouriers.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
              {couriers.length ? "لا توجد نتائج مطابقة للبحث." : "لم تتم إضافة مندوبين بعد."}
            </p>
          ) : (
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {filteredCouriers.map((courier) => {
                const courierState = getCourierAvailabilityState(courier, now);
                return (
                  <article
                    key={courier.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-200 hover:shadow-md sm:p-5"
                  >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                        <UserRound aria-hidden="true" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-extrabold">{courier.fullName}</h3>
                        <p className="mt-1 text-sm font-medium text-slate-500" dir="ltr">
                          @{courier.username}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                        courierState === "available"
                          ? "bg-emerald-50 text-emerald-800"
                          : courierState === "suspended"
                            ? "bg-red-50 text-red-700"
                            : "bg-slate-100 text-slate-600"
                      }`}>
                        {courierState === "available"
                          ? "متاح"
                          : courierState === "suspended"
                            ? "موقوف"
                            : "غير متاح"}
                      </span>
                    </div>
                  </div>

                  <dl className="mt-5 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="font-bold text-slate-500">آخر ظهور</dt>
                      <dd className="mt-1 font-semibold text-slate-800">{formatLastSeen(courier.lastSeenAt, now)}</dd>
                    </div>
                    <div>
                      <dt className="font-bold text-slate-500">طلبات تم توصيلها اليوم</dt>
                      <dd className="mt-1 font-semibold text-slate-800">{courier.deliveredToday}</dd>
                    </div>
                    <div>
                      <dt className="font-bold text-slate-500">طلبات نشطة الآن</dt>
                      <dd className="mt-1 font-semibold text-slate-800">{courier.activeOrders}</dd>
                    </div>
                  </dl>

                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setStatsCourier(courier)}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 text-sm font-bold text-teal-800 transition hover:bg-teal-100"
                    >
                      <Activity aria-hidden="true" className="h-4 w-4" />
                      إحصائيات 30 يوم
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateCourier(courier, !courier.isActive)}
                      disabled={busyCourierId !== null}
                      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                        courier.isActive
                          ? "border border-red-200 bg-white text-red-700 hover:bg-red-50"
                          : "bg-emerald-700 text-white hover:bg-emerald-800"
                      }`}
                    >
                      {busyCourierId === courier.id ? (
                        <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                      ) : (
                        <Power aria-hidden="true" className="h-4 w-4" />
                      )}
                      {courier.isActive ? "إيقاف الحساب" : "تفعيل الحساب"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetError("");
                        setResetCourier(courier);
                      }}
                      disabled={busyCourierId !== null}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <KeyRound aria-hidden="true" className="h-4 w-4" />
                      إعادة تعيين كلمة المرور
                    </button>
                  </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {isCreateOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-courier-title"
        >
          <section className="my-auto w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
            <h2 id="create-courier-title" className="text-xl font-extrabold">إنشاء حساب مندوب</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              سيصبح الحساب مفعّلًا، ويبدأ المندوب بحالة غير متاح حتى يفعّل استقباله للطلبات.
            </p>
            <form onSubmit={createCourier} className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-slate-700">
                اسم المستخدم
                <input
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  required
                  minLength={2}
                  maxLength={50}
                  className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 font-medium outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
                />
              </label>
              <label className="text-sm font-bold text-slate-700">
                الاسم الكامل <span className="font-normal text-slate-400">(اختياري)</span>
                <input
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  autoComplete="name"
                  maxLength={120}
                  className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 font-medium outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
                />
              </label>
              <label className="text-sm font-bold text-slate-700 sm:col-span-2">
                رقم الهاتف <span className="text-red-600">*</span>
                <input
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  type="tel"
                  autoComplete="tel"
                  required
                  minLength={6}
                  maxLength={25}
                  dir="ltr"
                  className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 text-right font-medium outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
                />
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  مطلوب لتمكين التواصل مع المندوب في الطلبات النشطة.
                </span>
              </label>
              <label className="text-sm font-bold text-slate-700">
                كلمة المرور
                <input
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 font-medium outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
                />
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  8 أحرف على الأقل، مع حرف ورقم.
                </span>
              </label>
              <label className="text-sm font-bold text-slate-700">
                تأكيد كلمة المرور
                <input
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 font-medium outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
                />
              </label>
              {createError ? (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800 sm:col-span-2">
                  {createError}
                </p>
              ) : null}
              <div className="flex flex-col-reverse gap-3 pt-1 sm:col-span-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={isCreating}
                  className="min-h-11 rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-extrabold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isCreating ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Plus aria-hidden="true" className="h-4 w-4" />}
                  {isCreating ? "جارٍ الإنشاء..." : "إنشاء الحساب"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {resetCourier ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-courier-password-title"
        >
          <section className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
            <h2 id="reset-courier-password-title" className="text-xl font-extrabold">
              إعادة تعيين كلمة المرور
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              الحساب: <span dir="ltr" className="font-bold">{resetCourier.username}</span>
            </p>
            <form onSubmit={resetCourierPassword} className="mt-5 space-y-4">
              <label className="block text-sm font-bold text-slate-700">
                كلمة المرور الجديدة
                <input
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
                />
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  8 أحرف على الأقل، مع حرف ورقم.
                </span>
              </label>
              <label className="block text-sm font-bold text-slate-700">
                تأكيد كلمة المرور
                <input
                  value={confirmNewPassword}
                  onChange={(event) => setConfirmNewPassword(event.target.value)}
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-50"
                />
              </label>
              {resetError ? (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">
                  {resetError}
                </p>
              ) : null}
              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setResetCourier(null);
                    setNewPassword("");
                    setConfirmNewPassword("");
                  }}
                  disabled={isResetting}
                  className="min-h-11 rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isResetting}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-extrabold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isResetting ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : <KeyRound aria-hidden="true" className="h-4 w-4" />}
                  {isResetting ? "جارٍ الحفظ..." : "حفظ كلمة المرور"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {statsCourier ? (
        <CourierStatsModal
          courierId={statsCourier.id}
          courierName={statsCourier.fullName}
          username={statsCourier.username}
          onClose={() => setStatsCourier(null)}
        />
      ) : null}
    </main>
  );
}
