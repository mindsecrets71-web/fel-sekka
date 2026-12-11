import Image from "next/image";
import Link from "next/link";

export default function PriceListPage() {
  return (
    <main className="min-h-screen bg-gray-50 p-4" dir="rtl">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-extrabold text-teal-900">قائمة الأسعار</h1>
          <Link href="/" className="text-teal-600 font-bold text-sm">رجوع</Link>
        </div>
        <div className="relative w-full rounded-2xl overflow-hidden shadow-lg border border-gray-200">
          <Image 
            src="/price-list.png" 
            alt="قائمة الأسعار" 
            width={1080} 
            height={1920} 
            className="w-full h-auto"
            priority
          />
        </div>
      </div>
    </main>
  );
}