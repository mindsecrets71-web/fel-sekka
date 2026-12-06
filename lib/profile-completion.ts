import { z } from "zod";

export const customerProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(/^01[0125]\d{8}$/),
    governorate: z.string().trim().min(1).max(100),
    agree: z.literal(true),
  })
  .strict();

export type CustomerProfileUpdate = {
  fullName: string;
  phone: string;
  governorate: string;
};

export type ProfileCompletionStore = {
  findAdminByEmail(email: string): Promise<unknown>;
  findCustomerByEmail(email: string): Promise<{ id: string; isActive: boolean } | null>;
  isActiveGovernorate(name: string): Promise<boolean>;
  updateCustomerProfile(customerId: string, data: CustomerProfileUpdate): Promise<number>;
};

export async function saveCustomerProfile(
  email: string | null | undefined,
  input: unknown,
  store: ProfileCompletionStore,
) {
  const normalizedEmail = email?.trim();
  if (!normalizedEmail) {
    return { status: 401, body: { error: "يرجى تسجيل الدخول." } } as const;
  }

  if (await store.findAdminByEmail(normalizedEmail)) {
    return { status: 403, body: { error: "هذا المسار مخصص لحسابات العملاء." } } as const;
  }

  const customer = await store.findCustomerByEmail(normalizedEmail);
  if (!customer?.isActive) {
    return { status: 403, body: { error: "حساب العميل غير متاح." } } as const;
  }

  const parsed = customerProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: "تحقق من الاسم ورقم الهاتف والمحافظة والموافقة المطلوبة." },
    } as const;
  }

  if (!(await store.isActiveGovernorate(parsed.data.governorate))) {
    return { status: 400, body: { error: "المحافظة المحددة غير متاحة." } } as const;
  }

  const updatedCount = await store.updateCustomerProfile(customer.id, {
    fullName: parsed.data.name,
    phone: parsed.data.phone,
    governorate: parsed.data.governorate,
  });

  if (updatedCount !== 1) {
    return { status: 403, body: { error: "حساب العميل غير متاح." } } as const;
  }

  return { status: 200, body: { message: "تم حفظ بياناتك بنجاح." } } as const;
}
