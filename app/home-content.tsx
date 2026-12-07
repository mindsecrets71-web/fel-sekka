"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

type IconName = "package" | "route" | "chat" | "bolt" | "shield" | "clock";

function Icon({
  name,
  className = "h-6 w-6",
}: {
  name: IconName;
  className?: string;
}) {
  const paths: Record<IconName, React.ReactNode> = {
    package: (
      <>
        <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
        <path d="m4.5 7.5 7.5 4 7.5-4M12 12v9M8 5.2l8 4.5" />
      </>
    ),
    route: (
      <>
        <circle cx="6" cy="18" r="2" />
        <circle cx="18" cy="6" r="2" />
        <path d="M8 18h3a3 3 0 0 0 3-3v-6a3 3 0 0 1 3-3" />
      </>
    ),
    chat: (
      <>
        <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5a7.5 7.5 0 1 1 17-3Z" />
        <path d="M8 11h.01M12 11h.01M16 11h.01" />
      </>
    ),
    bolt: <path d="m13 2-3 8H5l6 12 3-8h5L13 2Z" />,
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

const services: {
  href: string;
  icon: IconName;
  title: string;
  description: string;
  accent: string;
  background: string;
  action: string;
}[] = [
  {
    href: "/create-order",
    icon: "package",
    title: "اعمل طلبك بسهولة",
    description: "ابعت طلبك في خطوات بسيطة وسيب الباقي علينا.",
    accent: "text-teal-700",
    background: "bg-teal-50",
    action: "اطلب دلوقتي",
  },
  {
    href: "/track-order",
    icon: "route",
    title: "تابع طلبك",
    description: "اعرف طلبك وصل لفين وتابع كل تحديث لحظة بلحظة.",
    accent: "text-blue-700",
    background: "bg-blue-50",
    action: "تتبع طلبك",
  },
  {
    href: "/feedback",
    icon: "chat",
    title: "الشكاوى والمقترحات",
    description: "رأيك يهمنا، شاركنا أي ملاحظة أو اقتراح.",
    accent: "text-cyan-700",
    background: "bg-cyan-50",
    action: "تواصل معانا",
  },
];

const highlights: { icon: IconName; title: string; description: string }[] = [
  {
    icon: "bolt",
    title: "توصيل سريع",
    description: "طلبك في السكة بأسرع وقت",
  },
  {
    icon: "shield",
    title: "أمان وموثوقية",
    description: "نهتم بطلبك من البداية للنهاية",
  },
  {
    icon: "clock",
    title: "متابعة مستمرة",
    description: "خليك دايمًا عارف كل جديد",
  },
];

export default function HomeContent() {
  const { data: session } = useSession();
  const customerName =
    session?.user?.name?.trim() ||
    session?.user?.email?.split("@")[0] ||
    "ضيفنا";

  return (
    <div className="flex min-h-screen flex-col overflow-hidden bg-[#f5f9fc] text-slate-800">
      <header className="relative z-10 border-b border-slate-200/70 bg-white/90">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="Fel Sekka - الرئيسية">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-blue-600 text-white shadow-lg shadow-teal-900/10">
              <Icon name="package" className="h-6 w-6" />
            </span>
            <span className="text-xl font-extrabold tracking-tight text-slate-800 sm:text-2xl">
              Fel <span className="text-teal-600">Sekka</span>
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden text-left sm:block">
              <p className="text-xs text-slate-500">أهلاً بيك</p>
              <p className="max-w-40 truncate text-sm font-bold text-slate-800">
                {customerName}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-sm font-bold text-teal-700 sm:hidden" aria-hidden="true">
              {customerName.charAt(0)}
            </span>
            <button
              type="button"
              onClick={() => void signOut({ redirectTo: "/login" })}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:px-4"
            >
              <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 17l5-5-5-5M15 12H3" />
                <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
              </svg>
              <span className="hidden sm:inline">تسجيل الخروج</span>
              <span className="sm:hidden">خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-10 pt-6 sm:px-6 sm:pt-10 lg:px-8">
        <section className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-l from-[#0f766e] via-[#087f8c] to-[#2563a6] px-6 py-8 text-white shadow-xl shadow-teal-900/10 sm:px-10 sm:py-11 lg:px-14 lg:py-14">
          <div aria-hidden="true" className="absolute -left-16 -top-24 h-64 w-64 rounded-full border-[36px] border-white/5" />
          <div aria-hidden="true" className="absolute -bottom-36 right-1/3 h-72 w-72 rounded-full bg-cyan-300/10 blur-2xl" />
          <div className="relative grid items-center gap-8 md:grid-cols-[1.2fr_0.8fr]">
            <div className="max-w-2xl">
              <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-teal-50 sm:text-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                توصيل أسهل، يوم أهدى
              </span>
              <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl lg:text-5xl">
                أهلاً {customerName}،
                <span className="mt-2 block text-teal-100">
                  إيه اللي تحب نعمله النهاردة؟
                </span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-7 text-white/80 sm:text-base">
                مشوارك علينا. اطلب توصيلك، تابع طلباتك، أو ابعتلنا رأيك بكل سهولة.
              </p>
              <Link
                href="/create-order"
                className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-bold text-teal-800 shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                ابدأ طلب جديد
                <span aria-hidden="true">←</span>
              </Link>
            </div>

            <div className="relative mx-auto hidden h-56 w-full max-w-xs items-center justify-center md:flex lg:h-64">
              <div aria-hidden="true" className="absolute h-52 w-52 rounded-full bg-white/10 ring-1 ring-white/15 lg:h-60 lg:w-60" />
              <div aria-hidden="true" className="absolute bottom-8 left-4 right-4 h-10 rounded-[50%] border-b-2 border-dashed border-white/40" />
              <div className="relative flex h-36 w-44 items-center justify-center rounded-[2rem] border border-white/30 bg-white/15 shadow-2xl shadow-slate-950/10 backdrop-blur-sm lg:h-40 lg:w-48">
                <svg aria-hidden="true" className="h-28 w-32 text-white lg:h-32 lg:w-36" viewBox="0 0 120 100" fill="none">
                  <path d="M22 62h70l-7-25a8 8 0 0 0-8-6H43a8 8 0 0 0-8 6l-6 19" fill="currentColor" fillOpacity=".18" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
                  <path d="M18 62h79a7 7 0 0 1 7 7v7H18v-7a7 7 0 0 1 7-7Z" fill="currentColor" />
                  <path d="M43 32h31v23H37l6-23Z" fill="#a5f3fc" fillOpacity=".9" />
                  <path d="M78 32h-4v23h16l-6-17a8 8 0 0 0-6-6Z" fill="#bfdbfe" />
                  <circle cx="38" cy="77" r="9" fill="#0f766e" stroke="white" strokeWidth="3" />
                  <circle cx="86" cy="77" r="9" fill="#0f766e" stroke="white" strokeWidth="3" />
                  <path d="M49 66h27" stroke="white" strokeWidth="3" strokeLinecap="round" />
                  <path d="m56 44 5 5 10-11" stroke="#0f766e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <span className="absolute right-2 top-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-300 text-amber-900 shadow-lg">
                <Icon name="bolt" className="h-6 w-6" />
              </span>
              <span className="absolute bottom-6 left-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-teal-700 shadow-lg">
                <Icon name="route" className="h-5 w-5" />
              </span>
            </div>
          </div>
        </section>

        <section className="mt-9 sm:mt-12" aria-labelledby="services-title">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-teal-700">خدماتنا</p>
              <h2 id="services-title" className="mt-1 text-2xl font-extrabold text-slate-800 sm:text-3xl">
                اختار اللي يناسبك
              </h2>
            </div>
            <span className="hidden text-sm text-slate-500 sm:block">كل اللي تحتاجه في مكان واحد</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <Link
                key={service.href}
                href={service.href}
                className="group flex min-h-56 flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-teal-200 hover:shadow-xl hover:shadow-teal-900/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:p-6"
              >
                <span className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl ${service.background} ${service.accent} transition group-hover:scale-105`}>
                  <Icon name={service.icon} className="h-7 w-7" />
                </span>
                <h3 className="text-lg font-extrabold text-slate-800">{service.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-slate-500">{service.description}</p>
                <span className={`mt-5 inline-flex items-center gap-2 text-sm font-bold ${service.accent}`}>
                  {service.action}
                  <span className="transition group-hover:-translate-x-1" aria-hidden="true">←</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-9 grid gap-3 rounded-3xl border border-slate-200/70 bg-white p-4 shadow-sm sm:mt-10 sm:grid-cols-3 sm:p-5" aria-label="مميزات الخدمة">
          {highlights.map((highlight) => (
            <div key={highlight.title} className="flex items-center gap-3 rounded-2xl px-3 py-2 sm:px-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-50 to-blue-50 text-teal-700">
                <Icon name={highlight.icon} className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-slate-800">{highlight.title}</h3>
                <p className="mt-1 text-xs text-slate-500">{highlight.description}</p>
              </div>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-slate-200/70 bg-white/70 px-4 py-5 text-center text-xs text-slate-500 sm:text-sm">
        © {new Date().getFullYear()} Fel Sekka. كل الحقوق محفوظة.
      </footer>
    </div>
  );
}
