import { NextResponse } from "next/server";
import { isPromoActive } from "@/lib/promo";

export function GET() {
  return NextResponse.json(
    { active: isPromoActive() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
