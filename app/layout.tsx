import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "next-auth/react";
import BackButton from "@/app/back-button";

const cairo = Cairo({ subsets: ["arabic", "latin"] });

export const metadata: Metadata = {
  title: "Fel Sekka | في السكة",
  description: "اطلب توصيلك بسهولة",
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
          <BackButton />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}