"use client";

import Image from "next/image";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import {
  ArrowLeft,
  Bell,
  ClipboardList,
  Clock3,
  House,
  LogOut,
  MapPin,
  MoreHorizontal,
  PackageCheck,
  ShieldCheck,
  type LucideIcon,
  Zap,
} from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";

type HomeOrder = {
  id: string;
  orderNumber: string;
  createdAt: string;
  status: {
    code: string;
    nameAr: string;
    isFinal: boolean;
  };
  history: Array<{ createdAt: string }>;
};

const serviceCards = [
  {
    href: "/price-list",
    title: "قائمة الأسعار",
    description: "اعرف تكلفة مشوارك قبل الطلب",
    image: "/icon-prices.png",
    imageAlt: "أيقونة ثلاثية الأبعاد للأسعار",
    tone: "from-amber-50 to-orange-50",
  },
  {
    href: "/track-order",
    title: "متابعة طلبك",
    description: "تابع طلبك خطوة بخطوة",
    image: "/icon-track.png",
    imageAlt: "أيقونة ثلاثية الأبعاد لتتبع الطلب",
    tone: "from-teal-50 to-emerald-50",
  },
  {
    href: "/feedback",
    title: "الدعم والمساعدة",
    description: "شكاوى ومقترحات؟ إحنا معاك",
    image: "/icon-support.png",
    imageAlt: "أيقونة ثلاثية الأبعاد للدعم",
    tone: "from-orange-50 to-rose-50",
  },
];

const features: Array<{ label: string; Icon: LucideIcon }> = [
  { label: "توصيل سريع", Icon: Zap },
  { label: "أمان وموثوقية", Icon: ShieldCheck },
  { label: "متابعة لحظية", Icon: MapPin },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isHomeOrder(value: unknown): value is HomeOrder {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.orderNumber === "string" &&
    typeof value.createdAt === "string" &&
    isRecord(value.status) &&
    typeof value.status.code === "string" &&
    typeof value.status.nameAr === "string" &&
    typeof value.status.isFinal === "boolean" &&
    Array.isArray(value.history) &&
    value.history.every(
      (entry) => isRecord(entry) && typeof entry.createdAt === "string",
    )
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "غير متاح"
    : new Intl.DateTimeFormat("ar-EG", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function getErrorMessage(value: unknown, fallback: string) {
  return isRecord(value) && typeof value.error === "string"
    ? value.error
    : fallback;
}

export default function HomeContent() {
  const { data: session, status } = useSession();
  const [activeOrder, setActiveOrder] = useState<HomeOrder | null>(null);
  const [isLoadingOrder, setIsLoadingOrder] = useState(true);
  const [orderError, setOrderError] = useState("");
  const [refreshAttempt, setRefreshAttempt] = useState(0);
  const customerName = session?.user?.name?.trim() || "";
  const isCustomer = session?.user?.role === "customer";
  const isAdmin = session?.user?.role === "admin";
  const notificationCount = activeOrder?.history.length ?? 0;

  useEffect(() => {
    if (status !== "authenticated" || !isCustomer) return;

    const controller = new AbortController();

    async function loadActiveOrder() {
      try {
        const response = await fetch("/api/orders", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(getErrorMessage(data, "تعذر تحميل حالة الطلب."));
        }
        if (
          !isRecord(data) ||
          !Array.isArray(data.orders) ||
          !data.orders.every(isHomeOrder)
        ) {
          throw new Error("استجابة الطلبات غير صالحة.");
        }

        const order = data.orders.find(
          (item) =>
            !item.status.isFinal &&
            !["delivered", "cancelled", "rejected"].includes(item.status.code),
        );
        if (!controller.signal.aborted) {
          setActiveOrder(order ?? null);
          setOrderError("");
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setOrderError(
            error instanceof Error ? error.message : "تعذر تحميل حالة الطلب.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingOrder(false);
      }
    }

    void loadActiveOrder();
    return () => controller.abort();
  }, [isCustomer, refreshAttempt, status]);

  const lastOrderUpdate =
    activeOrder && activeOrder.history.length > 0
      ? activeOrder.history[activeOrder.history.length - 1].createdAt
      : activeOrder?.createdAt;

  return (
    <main className="min-h-screen bg-slate-50 pb-28 font-cairo text-slate-900 md:pb-10" dir="rtl">
      <header className="sticky top-0 z-40 border-b border-teal-900/5 bg-white/90 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Fel Sekka الرئيسية">
            <span className="relative h-10 w-10 overflow-hidden rounded-full border border-teal-100 bg-white shadow-sm">
              <Image src="/logo.png" alt="" fill sizes="40px" className="object-cover" />
            </span>
            <span className="text-lg font-black tracking-tight text-teal-900 sm:text-xl">
              Fel Sekka
            </span>
          </Link>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-teal-100 text-teal-800 shadow-sm ring-1 ring-teal-100">
              {session?.user?.image ? (
                <Image
                  src={session.user.image}
                  alt=""
                  fill
                  sizes="44px"
                  unoptimized
                  className="object-cover"
                />
              ) : (
                <span className="text-base font-black">
                  {customerName ? customerName.slice(0, 1) : "ف"}
                </span>
              )}
            </span>
            <div className="max-w-[42vw] sm:max-w-none">
              <p className="text-[10px] font-semibold text-slate-500 sm:text-xs">
                {customerName ? "مرحباً بعودتك" : "مرحباً بك"}
              </p>
              <p className="truncate text-xs font-extrabold text-slate-900 sm:text-sm">
                {customerName || "في السكة"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              aria-label="تسجيل الخروج"
              className="mr-1 flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl space-y-7 px-4 py-5 sm:px-6 sm:py-8">
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="relative isolate min-h-[270px] overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-800 via-teal-700 to-teal-500 px-5 py-7 text-white shadow-xl shadow-teal-900/15 sm:min-h-[320px] sm:px-9 sm:py-10"
        >
          <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
            <div className="absolute -left-20 -top-24 h-72 w-72 rounded-full bg-teal-300/15 blur-3xl" />
            <div className="absolute -bottom-28 right-1/3 h-64 w-64 rounded-full bg-orange-300/15 blur-3xl" />
          </div>
          <div className="pointer-events-none absolute inset-y-0 left-0 z-0 w-[52%] opacity-55 sm:w-[48%] sm:opacity-80">
            <Image
              src="/hero-delivery.png"
              alt=""
              fill
              sizes="(max-width: 640px) 52vw, 42vw"
              className="object-contain object-left mix-blend-screen"
              loading="eager"
              fetchPriority="high"
            />
          </div>
          <div className="relative z-10 max-w-[68%] sm:max-w-[58%]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-teal-50 backdrop-blur-sm sm:text-xs">
              <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-orange-300" />
              توصيلك في كل خطوة
            </span>
            <h1 className="mt-4 text-2xl font-black leading-tight sm:text-4xl">
              مرحباً بك في
              <span className="block text-orange-300">Fel Sekka</span>
            </h1>
            <p className="mt-2 max-w-sm text-sm font-medium leading-6 text-teal-50 sm:mt-3 sm:text-base">
              خدماتك أسهل وأسرع — اطلب اللي تحتاجه وسيبه علينا.
            </p>
            <Link
              href="/create-order"
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-black text-teal-800 shadow-lg shadow-teal-950/15 transition hover:-translate-y-0.5 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40 sm:mt-7 sm:px-6"
            >
              ابدأ الآن
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
          <span aria-hidden="true" className="absolute bottom-4 right-5 h-1 w-12 rounded-full bg-orange-300 sm:right-9" />
        </motion.section>

        {isCustomer && (
          <section aria-labelledby="home-active-order-heading">
            {isLoadingOrder ? (
              <div
                role="status"
                className="flex animate-pulse items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <span className="h-14 w-14 rounded-xl bg-slate-100" />
                <span className="h-4 flex-1 rounded bg-slate-100" />
              </div>
            ) : activeOrder ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="overflow-hidden rounded-2xl bg-gradient-to-l from-slate-950 via-teal-950 to-teal-800 text-white shadow-lg shadow-teal-950/10"
              >
                <Link
                  href="/track-order#active-order-heading"
                  className="flex min-h-28 items-center justify-between gap-3 p-4 transition hover:brightness-110 sm:px-6"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-orange-400/15 px-2.5 py-1 text-[10px] font-bold text-orange-200">
                        طلبك النشط
                      </span>
                      <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                        {activeOrder.status.nameAr}
                      </span>
                    </div>
                    <h2
                      id="home-active-order-heading"
                      className="mt-2 truncate text-sm font-black sm:text-base"
                    >
                      رقم الطلب: <span dir="ltr">{activeOrder.orderNumber}</span>
                    </h2>
                    <p className="mt-1 flex items-center gap-1.5 text-[11px] text-teal-100">
                      <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
                      آخر تحديث: {formatDate(lastOrderUpdate ?? activeOrder.createdAt)}
                    </p>
                  </div>
                  <span className="relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-xl sm:h-20 sm:w-20">
                    <Image
                      src="/box-icon.png"
                      alt="طرد للتوصيل"
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  </span>
                </Link>
              </motion.div>
            ) : orderError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-100 bg-white p-4 text-sm text-rose-800 shadow-sm"
              >
                <span>{orderError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsLoadingOrder(true);
                    setOrderError("");
                    setRefreshAttempt((attempt) => attempt + 1);
                  }}
                  className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold transition hover:bg-rose-50"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : null}
          </section>
        )}

        <section aria-labelledby="home-services-heading">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-teal-700">كل اللي تحتاجه</p>
              <h2 id="home-services-heading" className="mt-1 text-xl font-black text-slate-900 sm:text-2xl">
                خدماتنا
              </h2>
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1.5 text-[10px] font-bold text-teal-800 sm:text-xs">
              أسرع وأسهل
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            {serviceCards.map((service, index) => (
              <motion.div
                key={service.href}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.35, delay: index * 0.06 }}
                whileHover={{ y: -4 }}
              >
                <Link
                  href={service.href}
                  className="group flex h-full min-h-[168px] flex-col items-center rounded-2xl border border-slate-100 bg-white p-3 text-center shadow-sm transition hover:border-teal-100 hover:shadow-lg hover:shadow-teal-900/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-100 sm:min-h-[220px] sm:rounded-3xl sm:p-5"
                >
                  <span className={`relative mb-2 flex h-[76px] w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${service.tone} sm:mb-4 sm:h-28 sm:rounded-2xl`}>
                    <Image
                      src={service.image}
                      alt={service.imageAlt}
                      width={100}
                      height={100}
                      sizes="(max-width: 640px) 76px, 112px"
                      className="h-full w-full object-contain p-1 transition duration-300 group-hover:scale-105 sm:p-2"
                    />
                  </span>
                  <h3 className="text-xs font-black leading-5 text-slate-900 sm:text-base">
                    {service.title}
                  </h3>
                  <p className="mt-1 hidden text-xs leading-5 text-slate-500 sm:block">
                    {service.description}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          aria-labelledby="track-banner-heading"
          className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-l from-teal-800 via-teal-700 to-teal-600 px-5 py-5 text-white shadow-lg shadow-teal-900/10 sm:px-8 sm:py-7"
        >
          <div className="pointer-events-none absolute inset-y-0 left-0 z-0 w-[48%] opacity-50 sm:w-[42%] sm:opacity-75">
            <Image
              src="/track-banner.png"
              alt=""
              fill
              sizes="(max-width: 640px) 48vw, 35vw"
              className="object-contain object-left mix-blend-screen"
            />
          </div>
          <div className="relative z-10 max-w-[65%] sm:max-w-[58%]">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-teal-100 sm:text-xs">
              <PackageCheck aria-hidden="true" className="h-4 w-4 text-orange-300" />
              كل التفاصيل في مكان واحد
            </span>
            <h2 id="track-banner-heading" className="mt-2 text-lg font-black sm:text-2xl">
              تابع طلبك الآن
            </h2>
            <p className="mt-1 text-xs leading-5 text-teal-100 sm:text-sm">
              خليك مطمّن واعرف آخر تحديث لطلبك.
            </p>
            <Link
              href="/track-order"
              className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-black text-white ring-1 ring-white/25 transition hover:bg-white hover:text-teal-800 sm:text-sm"
            >
              متابعة الطلب
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </motion.section>

        <section
          aria-label="مميزات في السكة"
          className="grid grid-cols-3 divide-x divide-x-reverse divide-slate-200 rounded-2xl border border-slate-100 bg-white px-2 py-4 shadow-sm sm:px-5 sm:py-5"
        >
          {features.map(({ label, Icon }) => (
            <div key={label} className="flex flex-col items-center gap-2 px-1 text-center sm:flex-row sm:justify-center sm:gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700 sm:h-10 sm:w-10">
                <Icon aria-hidden="true" className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <span className="text-[10px] font-extrabold text-slate-700 sm:text-xs">
                {label}
              </span>
            </div>
          ))}
        </section>
      </div>

      <nav
        aria-label="التنقل الرئيسي"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto flex h-[68px] max-w-lg items-center justify-around px-2">
          <Link
            href="/track-order#history-heading"
            className="flex min-w-[68px] flex-col items-center gap-1 text-slate-400 transition hover:text-teal-700"
          >
            <ClipboardList aria-hidden="true" className="h-5 w-5" />
            <span className="text-[10px] font-bold">طلباتي</span>
          </Link>
          <Link
            href="/"
            aria-current="page"
            className="relative -translate-y-2 flex h-[58px] w-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-gradient-to-br from-teal-500 to-teal-700 text-white shadow-lg shadow-teal-700/30 ring-4 ring-slate-50 transition active:scale-95"
          >
            <House aria-hidden="true" className="h-5 w-5" />
            <span className="text-[9px] font-black">الرئيسية</span>
          </Link>
          <Link
            href="/track-order#active-order-heading"
            aria-label={
              notificationCount > 0
                ? `الإشعارات، ${notificationCount} تحديثات للطلب النشط`
                : "الإشعارات"
            }
            className="relative flex min-w-[68px] flex-col items-center gap-1 text-slate-400 transition hover:text-teal-700"
          >
            <span className="relative">
              <Bell aria-hidden="true" className="h-5 w-5" />
              {notificationCount > 0 && (
                <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black leading-none text-white ring-2 ring-white">
                  {notificationCount > 9 ? "9+" : notificationCount}
                </span>
              )}
            </span>
            <span className="text-[10px] font-bold">الإشعارات</span>
          </Link>
          <Link
            href={isAdmin ? "/admin/orders" : "/settings"}
            className="flex min-w-[68px] flex-col items-center gap-1 text-slate-400 transition hover:text-teal-700"
          >
            <MoreHorizontal aria-hidden="true" className="h-5 w-5" />
            <span className="text-[10px] font-bold">المزيد</span>
          </Link>
        </div>
      </nav>
    </main>
  );
}
