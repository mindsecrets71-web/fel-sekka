import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveCourierAccess } from "@/lib/courier-session";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { COURIER_REPORT_DELAY_MS } from "@/lib/order-workflow";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ id: string }> };

const reportSchema = z
  .object({
    result: z.enum(["DELIVERED", "NOT_DELIVERED"]),
    reasonCode: z
      .enum([
        "CUSTOMER_UNREACHABLE",
        "REFUSED",
        "WRONG_ADDRESS",
        "RESCHEDULED",
        "OTHER",
      ])
      .optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((report, context) => {
    if (
      report.result === "NOT_DELIVERED" &&
      report.reasonCode === "OTHER" &&
      !report.notes
    ) {
      context.addIssue({
        code: "custom",
        path: ["notes"],
        message: "اكتب سبب عدم التوصيل.",
      });
    }
  });

type ReportResult =
  | { kind: "reported"; status: { code: string; nameAr: string } }
  | { kind: "not-found" }
  | { kind: "not-owned" }
  | { kind: "reason-required" }
  | { kind: "closed" }
  | { kind: "invalid-state" }
  | { kind: "report-too-early"; remainingSeconds: number };

export async function POST(request: Request, context: RouteContext) {
  try {
    const access = await getActiveCourierAccess();
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "مصدر الطلب غير مسموح." }, { status: 403 });
    }

    const { id: orderId } = await context.params;
    if (!z.string().uuid().safeParse(orderId).success) {
      return NextResponse.json({ error: "رقم الطلب غير صالح." }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "البيانات ليست بصيغة JSON صحيحة." }, { status: 400 });
    }

    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التقرير غير صالحة." },
        { status: 400 },
      );
    }

    const report = parsed.data;
    const result = await prisma.$transaction(async (transaction): Promise<ReportResult> => {
      const lockedOrder = await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "Order"
        WHERE "id" = ${orderId}
        FOR UPDATE
      `;
      if (lockedOrder.length === 0) return { kind: "not-found" };

      const order = await transaction.order.findUnique({
        where: { id: orderId },
        select: {
          courierId: true,
          assignedAt: true,
          merchantId: true,
          status: { select: { code: true } },
        },
      });
      if (!order) return { kind: "not-found" };
      if (["delivered", "failed"].includes(order.status.code)) {
        return { kind: "closed" };
      }
      if (order.courierId !== access.courier.id) {
        return order.status.code === "awaiting_customer"
          ? { kind: "closed" }
          : { kind: "not-owned" };
      }
      if (
        report.result === "NOT_DELIVERED" &&
        !report.reasonCode &&
        !order.merchantId
      ) {
        return { kind: "reason-required" };
      }
      const allowedStatuses = order.merchantId
        ? ["picked_up", "awaiting_customer"]
        : ["assigned", "awaiting_customer"];
      if (!allowedStatuses.includes(order.status.code)) {
        return { kind: "invalid-state" };
      }

      const lastAssignment = order.assignedAt
        ? null
        : await transaction.deliveryAssignment.findFirst({
            where: { orderId, courierId: access.courier.id },
            select: { assignedAt: true },
            orderBy: { assignedAt: "desc" },
          });
      const acceptedAt = order.assignedAt ?? lastAssignment?.assignedAt;
      const remainingMs = acceptedAt
        ? COURIER_REPORT_DELAY_MS - (Date.now() - acceptedAt.getTime())
        : COURIER_REPORT_DELAY_MS;
      if (remainingMs > 0) {
        return {
          kind: "report-too-early",
          remainingSeconds: Math.ceil(remainingMs / 1000),
        };
      }

      const nextStatusCode = report.result === "DELIVERED" ? "delivered" : "awaiting_customer";
      const nextStatus = await transaction.orderStatus.findUnique({
        where: { code: nextStatusCode },
        select: { id: true, code: true, nameAr: true },
      });
      if (!nextStatus) {
        throw new Error(`Order status "${nextStatusCode}" is not configured.`);
      }

      const reportedAt = new Date();
      const disputeWindowEndsAt =
        report.result === "DELIVERED"
          ? new Date(reportedAt.getTime() + 24 * 60 * 60 * 1000)
          : null;

      await transaction.deliveryReport.create({
        data: {
          orderId,
          courierId: access.courier.id,
          actor: "COURIER",
          result: report.result,
          reasonCode: report.reasonCode ?? null,
          notes: report.notes ?? null,
          createdAt: reportedAt,
        },
      });
      await transaction.order.update({
        where: { id: orderId },
        data: {
          statusId: nextStatus.id,
          courierReportedAt: reportedAt,
          disputeWindowEndsAt,
          ...(report.result === "NOT_DELIVERED" ? { courierId: null } : {}),
        },
      });
      await transaction.orderStatusHistory.create({
        data: {
          orderId,
          statusId: nextStatus.id,
          note:
            report.result === "DELIVERED"
              ? "تم تأكيد التوصيل بواسطة المندوب."
              : report.reasonCode
                ? `لم يتم التوصيل: ${report.reasonCode}.`
                : "لم يتم التوصيل بواسطة المندوب.",
        },
      });
      await transaction.orderEvent.create({
        data: {
          orderId,
          type: report.result,
          actor: "COURIER",
          actorId: access.courier.id,
          note:
            report.result === "NOT_DELIVERED"
              ? report.reasonCode ?? report.notes ?? "لم يتم التوصيل."
              : "تم تأكيد التوصيل بواسطة المندوب.",
        },
      });
      await transaction.deliveryAssignment.updateMany({
        where: {
          orderId,
          courierId: access.courier.id,
          releasedAt: null,
        },
        data: { releasedAt: reportedAt },
      });

      return {
        kind: "reported",
        status: { code: nextStatus.code, nameAr: nextStatus.nameAr },
      };
    });

    if (result.kind === "not-found") {
      return NextResponse.json({ error: "الطلب غير موجود." }, { status: 404 });
    }
    if (result.kind === "not-owned") {
      return NextResponse.json({ error: "الطلب غير مسند إليك." }, { status: 403 });
    }
    if (result.kind === "reason-required") {
      return NextResponse.json(
        { error: "سبب عدم التوصيل مطلوب." },
        { status: 400 },
      );
    }
    if (result.kind === "closed") {
      return NextResponse.json(
        { error: "تم تسجيل نتيجة هذا الطلب بالفعل." },
        { status: 409 },
      );
    }
    if (result.kind === "invalid-state") {
      return NextResponse.json(
        { error: "لا يمكن تسجيل نتيجة لهذا الطلب في حالته الحالية." },
        { status: 409 },
      );
    }
    if (result.kind === "report-too-early") {
      return NextResponse.json(
        {
          error: "يمكنك تسجيل نتيجة التوصيل بعد مرور 5 دقائق على قبول الطلب.",
          remainingSeconds: result.remainingSeconds,
        },
        { status: 409 },
      );
    }

    return NextResponse.json({ status: result.status, result: report.result });
  } catch (error) {
    console.error("Failed to report courier delivery result:", error);
    return NextResponse.json({ error: "تعذر تسجيل نتيجة التوصيل." }, { status: 500 });
  }
}
