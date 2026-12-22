import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "next-auth/react";
import BackButton from "@/app/back-button";
import MetaPixel from "@/components/MetaPixel";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";

const cairo = Cairo({ subsets: ["arabic", "latin"] });

export const metadata: Metadata = {
  title: "Fel Sekka | في السكة",
  description: "اطلب توصيلك بسهولة",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Fel Sekka",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  verification: {
    google: "2jh_d1erYB_RXjk_gMJ0fzl5cg3oUsRqzfpwW99FX3E",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f766e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className={`${cairo.className} bg-gray-50 text-gray-800 antialiased`}>
        <SessionProvider>
          <MetaPixel />
          <ServiceWorkerRegister />
          <BackButton />
          {children}
        </SessionProvider>
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt=""
            height="1"
            width="1"
            style={{ display: "none" }}
            src="https://www.facebook.com/tr?id=2193710694618461&ev=PageView&noscript=1"
          />
        </noscript>
      </body>
    </html>
  );
}