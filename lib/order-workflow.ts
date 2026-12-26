export const CUSTOMER_ORDER_STATUS_STEPS = [
  { code: "received", label: "تم الطلب" },
  { code: "assigned", label: "جاري الاستلام" },
  { code: "delivered", label: "تم التوصيل" },
] as const;

export const ORDER_STATUS_STEPS = [
  { code: "received", label: "تم الطلب" },
  { code: "picking_up", label: "جاري الاستلام" },
  { code: "picked_up", label: "تم الاستلام" },
  { code: "delivered", label: "تم التوصيل" },
] as const;
export const COURIER_REPORT_DELAY_MS = 5 * 60 * 1000;
export const FINAL_CUSTOMER_ORDER_STATUS_CODES = [
  "delivered",
  "failed",
  "cancelled",
  "rejected",
] as const;

export const ACTIVE_CUSTOMER_ORDER_STATUS_CODES = [
  "waiting_assignment",
  "assigned",
  "awaiting_customer",
  "disputed",
  "escalated",
] as const;

const activeCustomerOrderStatusCodes = new Set<string>(
  ACTIVE_CUSTOMER_ORDER_STATUS_CODES,
);

const finalCustomerOrderStatusCodes = new Set<string>(
  FINAL_CUSTOMER_ORDER_STATUS_CODES,
);

export function isFinalCustomerOrderStatus(
  statusCode: string,
  isFinal = false,
) {
  return isFinal || finalCustomerOrderStatusCodes.has(statusCode);
}

export function isActiveCustomerOrderStatus(statusCode: string) {
  return activeCustomerOrderStatusCodes.has(statusCode);
}

const legacyStageIndexes: Record<string, number> = {
  reviewing: 1,
  delivering: 2,
  courier_assigned: 1,
  assigned: 1,
};

// ربط الحالات القديمة بالجديدة (عشان الطلبات القديمة متبوظش)
const customerStatusAliases: Record<string, string> = {
  waiting_courier: "assigned",
  waiting_assignment: "received",
  picking_up: "assigned",
  courier_assigned: "assigned",
  assigned: "assigned",
  awaiting_customer: "assigned",
  disputed: "assigned",
  escalated: "assigned",
  in_transit: "assigned",
  reviewing: "assigned",
  delivering: "assigned",
};

const customerStatusLabels: Record<string, string> = {
  waiting_assignment: "جاري البحث عن مندوب...",
  assigned: "جاري الاستلام",
  delivered: "تم التوصيل",
  cancelled: "تم إلغاء الطلب",
  awaiting_customer: "لم يتم التوصيل - في انتظار ردك",
  failed: "لم يتم التوصيل",
  disputed: "الطلب قيد مراجعة الاعتراض",
  escalated: "تم تصعيد الطلب للمراجعة",
};

export function getOrderStageIndex(statusCode: string) {
  const legacyIndex = legacyStageIndexes[statusCode];
  if (legacyIndex !== undefined) return legacyIndex;
  return ORDER_STATUS_STEPS.findIndex((step) => step.code === statusCode);
}

export function getCustomerOrderStageIndex(statusCode: string) {
  const customerStatusCode = customerStatusAliases[statusCode] ?? statusCode;
  return CUSTOMER_ORDER_STATUS_STEPS.findIndex(
    (step) => step.code === customerStatusCode,
  );
}

export function getCustomerOrderStatusLabel(statusCode: string) {
  const explicitLabel = customerStatusLabels[statusCode];
  if (explicitLabel) return explicitLabel;
  const stageIndex = getCustomerOrderStageIndex(statusCode);
  return stageIndex < 0 ? null : CUSTOMER_ORDER_STATUS_STEPS[stageIndex].label;
}

export function canAdvanceOrderStatus(
  currentStatusCode: string,
  nextStatusCode: string,
) {
  const currentIndex = getOrderStageIndex(currentStatusCode);
  const nextIndex = getOrderStageIndex(nextStatusCode);
  if (currentIndex < 0 || nextIndex !== currentIndex + 1) return false;
  return true;
}

export function canSubmitOrderRating(statusCode: string, alreadyRated: boolean) {
  return statusCode === "delivered" && !alreadyRated;
}

export function canCancelCustomerOrder(statusCode: string) {
  return statusCode === "waiting_assignment";
}
