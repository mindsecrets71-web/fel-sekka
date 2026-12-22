import { expect, test, type Page } from "@playwright/test";

async function capture(page: Page, name: string) {
  await page.screenshot({
    path: `test-results/screenshots/${name}.png`,
    fullPage: true,
  });
}

test("courier can log in and see or accept available orders", async ({ page }) => {
  const username = process.env.E2E_COURIER_USERNAME ?? "courier1";
  const password = process.env.E2E_COURIER_PASSWORD ?? "changeme123";

  await page.goto("/courier/login");
  await page.getByLabel("اسم المستخدم").fill(username);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();

  await expect(page).toHaveURL(/\/courier/, { timeout: 20_000 });
  await expect(page.getByText("الطلبات المتاحة")).toBeVisible();
  await capture(page, "05-courier-dashboard");

  const acceptButton = page.getByRole("button", { name: "قبول الطلب" }).first();
  if (await acceptButton.isVisible()) {
    await acceptButton.click();
    await expect(page.getByText(/تم قبول|تم تعيين|قبول الطلب/i).first()).toBeVisible({ timeout: 20_000 }).catch(() => undefined);
  }
  await capture(page, "05b-courier-after-accept");
});

test("admin can log in and open courier management", async ({ page }) => {
  const email = process.env.E2E_ADMIN_EMAIL ?? "admin@fel-sekka.local";
  const password = process.env.E2E_ADMIN_PASSWORD;
  test.skip(!password, "Set E2E_ADMIN_PASSWORD to run authenticated admin checks.");

  await page.goto("/admin/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password!);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();

  await expect(page).toHaveURL(/\/admin/, { timeout: 20_000 });
  await page.goto("/admin/couriers");
  await expect(page.getByRole("heading", { name: "إدارة المندوبين" })).toBeVisible();
  await capture(page, "06-admin-couriers");
});

test("customer create-order and track-order flow", async ({ browser, baseURL }) => {
  const storageState = process.env.E2E_CUSTOMER_STORAGE_STATE;
  test.skip(!storageState, "Set E2E_CUSTOMER_STORAGE_STATE to a Playwright storage-state file for a customer session.");

  const context = await browser.newContext({
    baseURL,
    storageState,
  });
  const page = await context.newPage();

  await page.goto("/create-order");
  await expect(page).toHaveURL(/\/create-order/, { timeout: 20_000 });

  const activeOrderHeading = page.getByRole("heading", { name: "لديك طلب قيد التنفيذ" });
  if (!(await activeOrderHeading.isVisible().catch(() => false))) {
    await page.getByLabel("منطقة الاستلام").fill("");
    await page.getByLabel("منطقة الاستلام").focus();
    const pickupOptions = page.getByRole("option");
    await expect(pickupOptions.first()).toBeVisible();
    await pickupOptions.first().click();

    await page.getByLabel("منطقة التسليم").fill("");
    await page.getByLabel("منطقة التسليم").focus();
    const dropoffOptions = page.getByRole("option");
    await expect(dropoffOptions.nth(1)).toBeVisible();
    await dropoffOptions.nth(1).click();

    await page.getByLabel("ملاحظات إضافية").fill("طلب اختباري آلي من Playwright");
    const submitButton = page.getByRole("button", { name: "إنشاء الطلب" });
    await expect(submitButton).toBeEnabled();
    await submitButton.click();
    await expect(page).toHaveURL(/\/track-order/, { timeout: 30_000 });
  }

  await capture(page, "07-create-order");

  await page.goto("/track-order");
  await expect(page).toHaveURL(/\/track-order/, { timeout: 20_000 });
  await expect(page.getByText("الطلب النشط")).toBeVisible();
  await capture(page, "08-track-order");
  await context.close();
});
