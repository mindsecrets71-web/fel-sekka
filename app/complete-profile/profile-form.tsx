"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

const GOVERNORATES = [
  "القاهرة", "الجيزة", "الإسكندرية", "الدقهلية", "الشرقية", "المنوفية",
  "القليوبية", "البحيرة", "الغربية", "بورسعيد", "دمياط", "الإسماعيلية",
  "السويس", "كفر الشيخ", "الفيوم", "بني سويف", "المنيا", "أسيوط",
  "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر", "الوادي الجديد",
  "مطروح", "شمال سيناء", "جنوب سيناء"
];

export default function CompleteProfileForm() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    governorate: "",
    agree: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (session?.user?.role === "admin") {
      router.replace("/admin/orders");
      return;
    }

    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }

  }, [router, session?.user?.role, status]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.agree || !formData.governorate || !formData.phone) {
      alert("يرجى إكمال جميع البيانات والموافقة على الشروط");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/complete-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        router.replace("/");
        return;
      }

      const result: unknown = await res.json().catch(() => null);
      const message =
        typeof result === "object" &&
        result !== null &&
        "error" in result &&
        typeof result.error === "string"
          ? result.error
          : "تعذر حفظ البيانات. حاول مرة أخرى.";
      setSubmitError(message);
    } catch (error) {
      console.error("Failed to submit customer profile:", error);
      setSubmitError("تعذر الاتصال بالخادم. تحقق من اتصالك وحاول مرة أخرى.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (status === "loading" || status === "unauthenticated" || session?.user?.role === "admin") {
    return <div>جاري التحقق من الحساب...</div>;
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-gray-50">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-lg">
        <h1 className="text-2xl font-bold text-teal-700 mb-6 text-center">إكمال البيانات</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {submitError && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {submitError}
            </p>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">الاسم</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              placeholder="اكتب الاسم الذي تريد ظهوره"
              className="w-full border p-3 rounded-lg"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">المحافظة</label>
            <select
              required
              className="w-full border p-3 rounded-lg bg-white"
              value={formData.governorate}
              onChange={(e) => setFormData({ ...formData, governorate: e.target.value })}
            >
              <option value="">اختر المحافظة</option>
              {GOVERNORATES.map((governorate) => (
                <option key={governorate} value={governorate}>{governorate}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">رقم الهاتف</label>
            <input
              type="tel"
              required
              className="w-full border p-3 rounded-lg text-right"
              placeholder="01xxxxxxxxx"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            />
          </div>

          <div className="flex items-center gap-2 mt-2">
            <input
              type="checkbox"
              id="agree"
              className="w-5 h-5 accent-teal-600"
              checked={formData.agree}
              onChange={(e) => setFormData({ ...formData, agree: e.target.checked })}
            />
            <label htmlFor="agree" className="text-sm text-gray-600">
              أوافق على إرسال الإشعارات وتفعيل الموقع
            </label>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-4 w-full bg-teal-600 text-white font-bold py-3 rounded-xl hover:bg-teal-700 transition"
          >
            {isSubmitting ? "جارٍ حفظ البيانات..." : "حفظ البيانات والمتابعة"}
          </button>
        </form>
      </div>
    </main>
  );
}
