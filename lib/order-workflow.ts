export const CUSTOMER_ORDER_STATUS_STEPS = [
  { code: "received", label: "تم استلام طلبك" },
  { code: "waiting_courier", label: "سيقوم مندوب الشحن بالاتصال بك خلال دقائق" },
  { code: "picked_up", label: "تم استلام الشحنة من العميل" },
  { code: "in_transit", label: "الطلب في الطريق" },
  { code: "delivered", label: "تم توصيل الطلب" },
] as const;

export const ORDER_STATUS_STEPS = [
  { code: CUSTOMER_ORDER_STATUS_STEPS[0].code, label: CUSTOMER_ORDER_STATUS_STEPS[0].label },
  { code: CUSTOMER_ORDER_STATUS_STEPS[1].code, label: CUSTOMER_ORDER_STATUS_STEPS[1].label },
  { code: "courier_assigned", label: CUSTOMER_ORDER_STATUS_STEPS[1].label },
  { code: CUSTOMER_ORDER_STATUS_STEPS[2].code, label: CUSTOMER_ORDER_STATUS_STEPS[2].label },
  { code: CUSTOMER_ORDER_STATUS_STEPS[3].code, label: CUSTOMER_ORDER_STATUS_STEPS[3].label },
  { code: CUSTOMER_ORDER_STATUS_STEPS[4].code, label: CUSTOMER_ORDER_STATUS_STEPS[4].label },
] as const;

const legacyStageIndexes: Record<string, number> = {
  reviewing: 1,
  delivering: 4,
};

const customerStatusAliases: Record<string, string> = {
  courier_assigned: CUSTOMER_ORDER_STATUS_STEPS[1].code,
  reviewing: CUSTOMER_ORDER_STATUS_STEPS[1].code,
  delivering: CUSTOMER_ORDER_STATUS_STEPS[3].code,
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
