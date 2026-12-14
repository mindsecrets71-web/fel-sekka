import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { retryWaitingAssignments } from "@/lib/dispatch";

function isAuthorized(request: Request) {
  const expectedToken = process.env.AUTH_INTERNAL_TOKEN;
  const authorization = request.headers.get("authorization");
  if (!expectedToken || !authorization?.startsWith("Bearer ")) return false;

  const provided = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(expectedToken);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function dispatchWaitingOrders(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "غير مصرح." }, { status: 401 });
  }

  try {
    const assigned = await retryWaitingAssignments();
    return NextResponse.json({ assigned });
  } catch (error) {
    console.error("Internal courier dispatch failed:", error);
    return NextResponse.json({ error: "تعذر إعادة إسناد الطلبات." }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return dispatchWaitingOrders(request);
}

export async function POST(request: Request) {
  return dispatchWaitingOrders(request);
}
