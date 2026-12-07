"use client";

import Image from "next/image";
import { signIn } from "next-auth/react";

export default function LoginPage() {
  return (
    <main className="relative min-h-screen flex items-center justify-center overflow-hidden bg-gradient-to-br from-teal-600 via-teal-500 to-emerald-400 p-4" dir="rtl">
      
      {/* خلفية زخرفية */}
      <div className="absolute top-[-10%] right-[-10%] w-96 h-96 bg-white/10 rounded-full blur-3xl"></div>
      <div className="absolute bottom-[-10%] left-[-10%] w-96 h-96 bg-teal-300/20 rounded-full blur-3xl"></div>

      <div className="relative z-10 w-full max-w-md">
        <div className="bg-white/95 backdrop-blur-sm rounded-3xl shadow-2xl p-8 sm:p-10 text-center border border-white/20">
          
          {/* اللوجو */}
          <div className="relative w-28 h-28 mx-auto mb-6 rounded-full overflow-hidden shadow-lg border-4 border-white bg-white">
            <Image src="/logo.png" alt="Fel Sekka Logo" fill className="object-cover" priority />
          </div>

          {/* الترحيب */}
          <h1 className="text-3xl font-extrabold text-teal-900 mb-2">مرحباً بك في Fel Sekka</h1>
          <p className="text-gray-500 mb-8">اطلب توصيلك بسهولة وسرعة من مكانك</p>

          {/* زرار تسجيل الدخول */}
          <button
            onClick={() => signIn("google", { callbackUrl: "/" })}
            className="w-full flex items-center justify-center gap-3 bg-white border-2 border-gray-200 text-gray-700 font-bold py-4 rounded-xl shadow-sm hover:shadow-md hover:border-gray-300 transition-all active:scale-[0.98]"
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            تسجيل الدخول باستخدام Google
          </button>

          {/* تذييل بسيط */}
          <p className="mt-8 text-xs text-gray-400">
            بالمتابعة، أنت توافق على شروط الاستخدام وسياسة الخصوصية.
          </p>

        </div>
      </div>
    </main>
  );
}