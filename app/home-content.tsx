"use client";

import Image from "next/image";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { useState } from "react";

export default function HomeContent() {
  const { data: session } = useSession();
  const customerName = session?.user?.name?.split(" ")[0] || "عميلنا العزيز";

  return (
    <main className="min-h-screen bg-gray-50 flex flex-col font-cairo pb-20" dir="rtl">
      {/* 1. الشريط العلوي (مصغر وأنيق) */}
      <header className="bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-md mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="relative w-9 h-9 rounded-full overflow-hidden border border-teal-100">
              <Image src="/logo.png" alt="Logo" fill className="object-cover" />
            </div>
            <span className="font-bold text-teal-900 text-lg">Fel Sekka</span>
          </div>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="text-xs bg-red-50 text-red-600 px-3 py-1.5 rounded-full font-semibold flex items-center gap-1"
          >
            خروج
          </button>
        </div>
      </header>

      <div className="max-w-md mx-auto w-full px-4 pt-6">
        
        {/* 2. الترحيب (مضغوط وأنيق) */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-800">أهلاً، {customerName} 👋</h1>
            <p className="text-sm text-gray-500 mt-1">إيه اللي تحب نعمله النهاردة؟</p>
          </div>
          <div className="w-14 h-14 bg-teal-100 rounded-full flex items-center justify-center p-1">
            <Image src="/logo.png" alt="Logo" width={48} height={48} className="object-contain rounded-full" />
          </div>
        </div>

        {/* 3. كارت رئيسي (اعمل طلبك) */}
        <Link href="/create-order" className="block bg-gradient-to-l from-teal-600 to-teal-800 rounded-2xl p-5 text-white shadow-md relative overflow-hidden mb-6">
          <div className="absolute right-0 bottom-0 opacity-10">
             <svg className="w-32 h-32" fill="currentColor" viewBox="0 0 24 24"><path d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0" /></svg>
          </div>
          <div className="relative z-10 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold mb-1">اعمل طلبك بسهولة</h2>
              <p className="text-teal-100 text-sm">اطلب أي حاجة وإحنا نوصلها لباب البيت</p>
            </div>
            <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center">
              <span className="text-2xl font-bold">+</span>
            </div>
          </div>
        </Link>

        {/* 4. كروت الخدمات (أفقية ومضغوطة) */}
        <h2 className="text-lg font-bold text-gray-800 mb-3">خدماتنا</h2>
        <div className="grid grid-cols-2 gap-3 mb-8">
          <Link href="/track-order" className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center text-center">
            <div className="w-10 h-10 bg-blue-50 rounded-full flex items-center justify-center mb-2">
              <svg className="w-5 h-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
            </div>
            <h3 className="text-sm font-bold text-gray-800">متابعة طلبك</h3>
            <p className="text-[11px] text-gray-500 mt-1">اعرف حالة الطلب</p>
          </Link>

          <Link href="/feedback" className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center text-center">
            <div className="w-10 h-10 bg-purple-50 rounded-full flex items-center justify-center mb-2">
              <svg className="w-5 h-5 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
            </div>
            <h3 className="text-sm font-bold text-gray-800">شكاوى ومقترحات</h3>
            <p className="text-[11px] text-gray-500 mt-1">رأيك يهمنا</p>
          </Link>
        </div>
<Link 
  href="/price-list" 
  className="bg-white p-6 rounded-2xl shadow-sm hover:shadow-lg transition-all border border-teal-50 group relative overflow-hidden flex flex-col items-center text-center"
>
  <div className="mb-4 flex h-24 w-full items-center justify-center rounded-xl bg-gradient-to-br from-teal-50 to-emerald-100 text-teal-700">
    <svg
      aria-hidden="true"
      className="h-12 w-12"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.7"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8 3.75h6.5L19 8.25v11A1.75 1.75 0 0 1 17.25 21h-9.5A1.75 1.75 0 0 1 6 19.25v-13.5A2 2 0 0 1 8 3.75Z"
      />
      <path strokeLinecap="round" strokeLinejoin="round" d="M14 4v4.5h4.5M9 12h6m-6 3.5h6" />
    </svg>
  </div>
  <h2 className="text-xl font-bold text-teal-900 mb-2">قائمة الأسعار</h2>
  <p className="text-gray-500 text-sm leading-relaxed">اعرف سعر التوصيل لأي منطقة</p>
</Link>
        {/* 5. شريط المزايا (صغير) */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
          <div className="flex justify-around items-center text-center">
            <div className="flex flex-col items-center gap-1">
              <div className="text-teal-600 bg-teal-50 p-2 rounded-full"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg></div>
              <span className="text-xs font-bold text-gray-700">توصيل سريع</span>
            </div>
            <div className="h-8 w-px bg-gray-200"></div>
            <div className="flex flex-col items-center gap-1">
              <div className="text-teal-600 bg-teal-50 p-2 rounded-full"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg></div>
              <span className="text-xs font-bold text-gray-700">آمن وموثوق</span>
            </div>
            <div className="h-8 w-px bg-gray-200"></div>
            <div className="flex flex-col items-center gap-1">
              <div className="text-teal-600 bg-teal-50 p-2 rounded-full"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg></div>
              <span className="text-xs font-bold text-gray-700">متابعة لحظية</span>
            </div>
          </div>
        </div>

      </div>

      {/* 6. شريط سفلي (Bottom Nav) - زي التطبيقات */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 max-w-md mx-auto">
        <div className="flex justify-around items-center h-16">
          <Link href="/" className="flex flex-col items-center text-teal-600">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
            <span className="text-[10px] font-bold mt-1">الرئيسية</span>
          </Link>
          <Link href="/track-order" className="flex flex-col items-center text-gray-400 hover:text-teal-600">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
            <span className="text-[10px] font-bold mt-1">طلباتي</span>
          </Link>
          <Link href="/settings" className="flex flex-col items-center text-gray-400 hover:text-teal-600">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
            <span className="text-[10px] font-bold mt-1">حسابي</span>
          </Link>
        </div>
      </nav>

    </main>
  );
}