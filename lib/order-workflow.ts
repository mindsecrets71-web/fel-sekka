export const ORDER_STATUS_STEPS = [
  { code: "received", label: "تم استلام طلبك" },
  { code: "waiting_courier", label: "في انتظار تعيين مندوب" },
  { code: "courier_assigned", label: "تم تعيين المندوب" },
  { code: "picked_up", label: "تم استلام الشحنة من العميل" },
  { code: "in_transit", label: "الطلب في الطريق" },
  { code: "delivered", label: "تم توصيل الطلب" },
] as const;

export const CUSTOMER_ORDER_STATUS_STEPS = [
  { code: "received", label: "تم استلام طلبك" },
  { code: "waiting_courier", label: "سيقوم مندوب الشحن بالاتصال بك خلال دقائق" },
  { code: "picked_up", label: "تم استلام الشحنة من العميل" },
  { code: "in_transit", label: "الطلب في الطريق" },
  { code: "delivered", label: "تم توصيل الطلب" },
] as const;

const legacyStageIndexes: Record<string, number> = {
  reviewing: 1,
  delivering: 4,
};

const customerStageIndexes: Record<string, number> = {
  received: 0,
  waiting_courier: 1,
  courier_assigned: 1,
  picked_up: 2,
  in_transit: 3,
  delivered: 4,
  reviewing: 1,
  delivering: 3,
};

export function getOrderStageIndex(statusCode: string) {
  const legacyIndex = legacyStageIndexes[statusCode];
  if (legacyIndex !== undefined) return legacyIndex;

  return ORDER_STATUS_STEPS.findIndex((step) => step.code === statusCode);
}

export function getCustomerOrderStageIndex(statusCode: string) {
  return customerStageIndexes[statusCode] ?? -1;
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
