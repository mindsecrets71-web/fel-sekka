"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

export default function HomeContent() {
  const { data: session } = useSession();
  
  // بنجيب الاسم من الجلسة، ولو مش موجود بنستخدم "عميلنا العزيز"
  const customerName = session?.user?.name?.split(" ")[0] || "عميلنا العزيز";

  return (
    <main className="min-h-screen bg-gradient-to-b from-teal-50 to-white flex flex-col font-cairo" dir="rtl">
      {/* 1. الشريط العلوي */}
      <header className="bg-white shadow-sm border-b border-teal-100 sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-3 flex justify-between items-center">
          <Link href="/" className="flex items-center gap-3">
            {/* اللوجو المؤقت - هنغيره بالصورة */}
            <div className="w-10 h-10 bg-teal-600 rounded-full flex items-center justify-center text-white font-bold text-xl shadow-md">
              F
            </div>
            <span className="font-bold text-teal-900 text-lg tracking-tight">Fel Sekka</span>
          </Link>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600 hidden sm:block font-semibold">
              أهلاً، {customerName}
            </span>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="text-sm bg-red-50 text-red-600 px-4 py-2 rounded-lg hover:bg-red-100 transition font-semibold flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              خروج
            </button>
          </div>
        </div>
      </header>

      {/* 2. القسم الترحيبي */}
      <section className="flex-1">
        <div className="max-w-5xl mx-auto px-4 py-8">
          
          {/* الترحيب */}
          <div className="bg-gradient-to-l from-teal-800 to-teal-600 rounded-3xl p-8 sm:p-12 text-white shadow-xl mb-10 relative overflow-hidden">
            {/* خلفية زخرفية خفيفة */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-10 rounded-full blur-3xl -mr-20 -mt-20"></div>
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-white opacity-10 rounded-full blur-2xl -ml-10 -mb-10"></div>
            
            <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="text-center md:text-right">
                <h1 className="text-3xl sm:text-4xl font-bold mb-3">أهلاً {customerName}، إيه اللي تحب نعمله النهاردة؟</h1>
                <p className="text-teal-50 text-lg opacity-90 max-w-lg">
                  اطلب توصيل أي حاجة من أي مكان في السويس، وتابع طلبك لحد باب البيت.
                </p>
              </div>
              {/* ممكن هنا تحط صورة المندوب أو العربية */}
              <div className="w-32 h-32 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
                <svg className="w-16 h-16 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0" />
                </svg>
              </div>
            </div>
          </div>

          {/* كروت الخدمات */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-12">
            <Link href="/create-order" className="bg-white p-6 rounded-2xl shadow-sm hover:shadow-lg transition-all border border-teal-50 group relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-teal-50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110"></div>
              <div className="relative z-10">
                <div className="w-14 h-14 bg-teal-100 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition">
                  <svg className="w-7 h-7 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </div>
                <h2 className="text-xl font-bold text-teal-900 mb-2">اعمل طلبك بسهولة</h2>
                <p className="text-gray-500 text-sm leading-relaxed mb-4">اطلب توصيل أي حاجة من أي مكان في السويس، وإحنا نوصلها.</p>
                <span className="text-teal-600 font-bold text-sm flex items-center gap-1 group-hover:gap-2 transition-all">
                  ابدأ الآن <span>←</span>
                </span>
              </div>
            </Link>

            <Link href="/track-order" className="bg-white p-6 rounded-2xl shadow-sm hover:shadow-lg transition-all border border-blue-50 group relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-blue-50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110"></div>
              <div className="relative z-10">
                <div className="w-14 h-14 bg-blue-100 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition">
                  <svg className="w-7 h-7 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                </div>
                <h2 className="text-xl font-bold text-blue-900 mb-2">تابع طلبك</h2>
                <p className="text-gray-500 text-sm leading-relaxed mb-4">اعرف حالة طلبك ووقت وصوله، وكن مطمن.</p>
                <span className="text-blue-600 font-bold text-sm flex items-center gap-1 group-hover:gap-2 transition-all">
                  تابع الآن <span>←</span>
                </span>
              </div>
            </Link>

            <Link href="/feedback" className="bg-white p-6 rounded-2xl shadow-sm hover:shadow-lg transition-all border border-purple-50 group relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-purple-50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110"></div>
              <div className="relative z-10">
                <div className="w-14 h-14 bg-purple-100 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition">
                  <svg className="w-7 h-7 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </div>
                <h2 className="text-xl font-bold text-purple-900 mb-2">الشكاوى والمقترحات</h2>
                <p className="text-gray-500 text-sm leading-relaxed mb-4">رأيك يهمنا جدًا. شاركنا أي ملاحظة أو اقتراح.</p>
                <span className="text-purple-600 font-bold text-sm flex items-center gap-1 group-hover:gap-2 transition-all">
                  تواصل معنا <span>←</span>
                </span>
              </div>
            </Link>
          </div>

          {/* قسم المزايا */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-8">
            <h2 className="text-center text-lg font-bold text-gray-800 mb-6">ليه تختار Fel Sekka؟</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center">
              <div className="flex flex-col items-center">
                <div className="w-12 h-12 bg-teal-50 rounded-full flex items-center justify-center mb-3">
                  <svg className="w-6 h-6 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <h3 className="font-bold text-teal-900">توصيل سريع</h3>
                <p className="text-sm text-gray-500 mt-1">طلبك في السكة بأسرع وقت ممكن</p>
              </div>
              <div className="flex flex-col items-center">
                <div className="w-12 h-12 bg-teal-50 rounded-full flex items-center justify-center mb-3">
                  <svg className="w-6 h-6 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
                <h3 className="font-bold text-teal-900">أمان وموثوقية</h3>
                <p className="text-sm text-gray-500 mt-1">نوتم طلبك من البداية للنهاية</p>
              </div>
              <div className="flex flex-col items-center">
                <div className="w-12 h-12 bg-teal-50 rounded-full flex items-center justify-center mb-3">
                  <svg className="w-6 h-6 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h3 className="font-bold text-teal-900">متابعة مستمرة</h3>
                <p className="text-sm text-gray-500 mt-1">خليك دايماً عارف كل جديد</p>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* 5. الفوتر */}
      <footer className="bg-gray-50 border-t border-gray-200 mt-12">
        <div className="max-w-5xl mx-auto px-4 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
            <div>
              <h3 className="font-bold text-gray-800 mb-3">Fel Sekka</h3>
              <p className="text-sm text-gray-500 leading-relaxed">خدمة توصيل سريعة وموثوقة في السويس. طلبك يوصل في السكة.</p>
            </div>
            <div>
              <h3 className="font-bold text-gray-800 mb-3">روابط سريعة</h3>
              <ul className="space-y-2 text-sm text-gray-500">
                <li><Link href="/create-order" className="hover:text-teal-600 transition">إنشاء طلب</Link></li>
                <li><Link href="/track-order" className="hover:text-teal-600 transition">متابعة طلب</Link></li>
                <li><Link href="/feedback" className="hover:text-teal-600 transition">الشكاوى والمقترحات</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-gray-800 mb-3">تواصل معنا</h3>
              <ul className="space-y-2 text-sm text-gray-500">
                <li>البريد الإلكتروني: support@felsekka.com</li>
                <li>الهاتف: 01000000000</li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-200 pt-6 text-center text-sm text-gray-400">
            © {new Date().getFullYear()} Fel Sekka. جميع الحقوق محفوظة.
          </div>
        </div>
      </footer>
    </main>
  );
}