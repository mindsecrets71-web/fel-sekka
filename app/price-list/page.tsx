import { Suspense } from "react";
import Link from "next/link";
import { getPricingData } from "./pricingData";

type PriceListPageProps = {
  searchParams: Promise<{ search?: string | string[] }>;
};

function formatPrice(price: number) {
  return `${new Intl.NumberFormat("ar-EG").format(price)} جنيه`;
}

export default function PriceListPage({ searchParams }: PriceListPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-600" dir="rtl">
          جارٍ تحميل قائمة الأسعار...
        </main>
      }
    >
      <PriceListContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PriceListContent({ searchParams }: PriceListPageProps) {
  const params = await searchParams;
  const searchParam = params.search;
  const search = (Array.isArray(searchParam) ? searchParam[0] ?? "" : searchParam ?? "").trim();
  const { routes, matchingRouteCount } = await getPricingData(search);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-800 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-teal-900">قائمة أسعار المشاوير</h1>
            <p className="mt-1 text-sm text-slate-600">
              ابحث عن منطقة لعرض أسعار الرحلات المتاحة منها وإليها.
            </p>
          </div>
          <Link href="/" className="text-sm font-bold text-teal-700 hover:text-teal-900">
            رجوع
          </Link>
        </header>

        <form
          action="/price-list"
          method="get"
          role="search"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
        >
          <label htmlFor="pricing-search" className="mb-2 block text-sm font-bold text-slate-800">
            ابحث باسم منطقة الانطلاق أو الوصول
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="pricing-search"
              name="search"
              type="search"
              defaultValue={search}
              placeholder="مثال: الحرية"
              className="min-h-12 flex-1 rounded-xl border border-slate-300 px-4 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            />
            <button
              type="submit"
              className="min-h-12 rounded-xl bg-teal-700 px-6 text-sm font-bold text-white transition hover:bg-teal-800"
            >
              بحث
            </button>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            يظهر السعر المعتمد للمشوار إن وُجد، وإلا يُحسب من السعر المرجعي الأعلى للمنطقتين.
          </p>
        </form>

        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {search ? (
            <>
              <div className="border-b border-slate-200 px-4 py-3 text-sm text-slate-600 sm:px-5">
                {matchingRouteCount > 0
                  ? `عدد النتائج: ${matchingRouteCount.toLocaleString("ar-EG")}`
                  : "لا توجد نتائج مطابقة"}
                {matchingRouteCount > routes.length && (
                  <span className="mr-2">
                    (يعرض أول {routes.length.toLocaleString("ar-EG")} نتيجة)
                  </span>
                )}
              </div>
              {routes.length > 0 && (
                <>
                  <div className="grid gap-3 p-3 sm:hidden">
                    {routes.map((route) => (
                      <article
                        key={`${route.from}:${route.to}`}
                        className="rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <p className="text-xs font-semibold text-slate-500">من</p>
                            <p className="mt-1 font-bold text-slate-900">{route.from}</p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-slate-500">إلى</p>
                            <p className="mt-1 font-bold text-slate-900">{route.to}</p>
                          </div>
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                          <span className="font-extrabold text-teal-700">
                            {formatPrice(route.price)}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                              route.isActive
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {route.isActive ? "متاح" : "غير متاح"}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                  <div className="hidden overflow-x-auto sm:block">
                    <table className="w-full min-w-[520px] text-right text-sm">
                      <thead className="bg-teal-50 text-teal-950">
                        <tr>
                          <th scope="col" className="px-4 py-3 font-extrabold sm:px-5">من</th>
                          <th scope="col" className="px-4 py-3 font-extrabold sm:px-5">إلى</th>
                          <th scope="col" className="px-4 py-3 font-extrabold sm:px-5">السعر</th>
                          <th scope="col" className="px-4 py-3 font-extrabold sm:px-5">التوفر</th>
                        </tr>
                      </thead>
                      <tbody>
                        {routes.map((route) => (
                          <tr
                            key={`${route.from}:${route.to}`}
                            className="border-t border-slate-100"
                          >
                            <th scope="row" className="px-4 py-3 font-semibold text-slate-800 sm:px-5">
                              {route.from}
                            </th>
                            <td className="px-4 py-3 text-slate-700 sm:px-5">{route.to}</td>
                            <td className="px-4 py-3 font-extrabold text-teal-700 sm:px-5">
                              {formatPrice(route.price)}
                            </td>
                            <td className="px-4 py-3 sm:px-5">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                                  route.isActive
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {route.isActive ? "متاح" : "غير متاح"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                <svg
                  aria-hidden="true"
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <circle cx="11" cy="11" r="7" strokeWidth="2" />
                  <path d="m16 16 4 4" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-700">
                اكتب اسم منطقة لعرض أسعار الرحلات المطابقة.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                سنعرض حتى 50 نتيجة لتسهيل التصفح.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
