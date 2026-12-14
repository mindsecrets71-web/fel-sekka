import { auth } from "@/auth";
import { NextResponse } from "next/server";

export default auth((request) => {
  if (request.nextUrl.pathname === "/courier/login") {
    return NextResponse.next();
  }

  if (request.auth?.user?.role !== "courier") {
    return NextResponse.redirect(new URL("/courier/login", request.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/courier/:path*"],
};
