export type PushDeliveryStore = {
  claimPendingDelivery(eventId: string, subscriptionId: string): Promise<boolean>;
  markDeliverySent(eventId: string, subscriptionId: string): Promise<void>;
  markDeliveryFailed(
    eventId: string,
    subscriptionId: string,
    errorCode: string,
  ): Promise<void>;
};

export async function deliverOrderPushOnce(
  eventId: string,
  subscriptionId: string,
  store: PushDeliveryStore,
  send: () => Promise<void>,
  onFailure?: (error: unknown) => Promise<void>,
): Promise<"sent" | "failed" | "already-processed"> {
  if (!(await store.claimPendingDelivery(eventId, subscriptionId))) {
    return "already-processed";
  }

  try {
    await send();
    await store.markDeliverySent(eventId, subscriptionId);
    return "sent";
  } catch (error) {
    const errorCode =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
        ? `HTTP_${error.statusCode}`
        : "DELIVERY_FAILED";
    await store.markDeliveryFailed(eventId, subscriptionId, errorCode);
    await onFailure?.(error);
    return "failed";
  }
}
