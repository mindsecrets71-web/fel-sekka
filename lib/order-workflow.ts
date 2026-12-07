export const CUSTOMER_ORDER_STATUS_STEPS = [
  { code: "received", label: "تم استلام طلبك بنجاح" },
  { code: "picking_up", label: "جاري استلام الطلب" },
  { code: "picked_up", label: "تم استلام الطلب" },
  { code: "delivered", label: "تم توصيل الطلب" },
] as const;

// نفس الحالات للوحة التحكم
export const ORDER_STATUS_STEPS = [
  { code: "received", label: "تم استلام طلبك بنجاح" },
  { code: "picking_up", label: "جاري استلام الطلب" },
  { code: "picked_up", label: "تم استلام الطلب" },
  { code: "delivered", label: "تم توصيل الطلب" },
] as const;

const legacyStageIndexes: Record<string, number> = {
  reviewing: 1,
  delivering: 2,
};

// ربط الحالات القديمة بالجديدة (عشان الطلبات القديمة متبوظش)
const customerStatusAliases: Record<string, string> = {
  waiting_courier: "received",
  courier_assigned: "received",
  in_transit: "picked_up",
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