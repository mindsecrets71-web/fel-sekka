import { z } from "zod";

const subscriptionPayloadSchema = z
  .object({
    endpoint: z
      .string()
      .url()
      .max(2048)
      .refine((value) => new URL(value).protocol === "https:"),
    expirationTime: z.number().int().positive().nullable().optional(),
    keys: z
      .object({
        p256dh: z.string().min(8).max(255),
        auth: z.string().min(8).max(255),
      })
      .strict(),
  })
  .strict();

const unsubscribePayloadSchema = z
  .object({
    endpoint: z
      .string()
      .url()
      .max(2048)
      .refine((value) => new URL(value).protocol === "https:"),
  })
  .strict();

export type PushSubscriptionInput = z.infer<typeof subscriptionPayloadSchema>;

export type PushSubscriptionStore = {
  saveSubscriptionAndEnable(
    customerId: string,
    subscription: PushSubscriptionInput,
  ): Promise<void>;
};

export type PushUnsubscriptionStore = {
  deactivateSubscription(customerId: string, endpoint: string): Promise<void>;
  countActiveSubscriptions(customerId: string): Promise<number>;
  disableNotifications(customerId: string): Promise<void>;
};

export class SubscriptionOwnershipConflictError extends Error {}

export async function savePushSubscription(
  customerId: string,
  input: unknown,
  store: PushSubscriptionStore,
) {
  const parsed = subscriptionPayloadSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: "اشتراك الإشعارات غير صالح." },
    } as const;
  }

  await store.saveSubscriptionAndEnable(customerId, parsed.data);
  return { status: 201, body: { subscribed: true } } as const;
}

export async function removePushSubscription(
  customerId: string,
  input: unknown,
  store: PushUnsubscriptionStore,
) {
  const parsed = unsubscribePayloadSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: "اشتراك الإشعارات غير صالح." },
    } as const;
  }

  await store.deactivateSubscription(customerId, parsed.data.endpoint);
  const activeCount = await store.countActiveSubscriptions(customerId);
  if (activeCount === 0) {
    await store.disableNotifications(customerId);
  }

  return {
    status: 200,
    body: { subscribed: false, notificationsEnabled: activeCount > 0 },
  } as const;
}
