import { NextResponse } from "next/server";

export async function GET() {
  // سعر ثابت مؤقتاً 40 جنيه لكل المشاوير
  return NextResponse.json(
    { available: true, priceEgp: "40.00", currency: "EGP" },
    { headers: { "Cache-Control": "no-store" } }
  );
}