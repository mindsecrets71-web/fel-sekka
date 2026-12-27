import { auth } from "@/auth";
import { NextResponse } from "next/server";

export default auth((request) => {
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (process.env.NODE_ENV === "production" && forwardedProto === "http") {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = "https:";
    return NextResponse.redirect(httpsUrl, 308);
  }

  if (request.method === "POST") {
    const origin = request.headers.get("origin");
    if (origin) {
      try {
        const originUrl = new URL(origin);
        const headers = new Headers(request.headers);
        headers.set("host", originUrl.host);
        headers.set("x-forwarded-host", originUrl.host);
        headers.set("x-forwarded-proto", originUrl.protocol.slice(0, -1));

        if (originUrl.host === "fel-sekka-production.up.railway.app") {
          return NextResponse.next({
            request: { headers },
          });
        }
      } catch {
        // Leave invalid origins unchanged for route-level validation.
      }
    }
  }

  if (!request.nextUrl.pathname.startsWith("/courier")) {
    return NextResponse.next();
  }

  if (request.nextUrl.pathname === "/courier/login") {
    return NextResponse.next();
  }

  if (request.auth?.user?.role !== "courier") {
    return NextResponse.redirect(new URL("/courier/login", request.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
