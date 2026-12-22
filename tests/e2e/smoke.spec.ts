import { expect, test, type Page } from "@playwright/test";

async function capture(page: Page, name: string) {
  await page.screenshot({
    path: `test-results/screenshots/${name}.png`,
    fullPage: true,
  });
}

test("homepage opens", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Fel Sekka|في السكة/i);
  await capture(page, "01-home");
});

test("customer login page exposes Google and courier options", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: /مرحبا|مرحباً|Fel Sekka/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /تسجيل الدخول باستخدام Google/i })).toBeVisible();
  await expect(page.getByRole("link", { name: "مندوب الشحن" })).toBeVisible();
  await capture(page, "02-customer-login");
});

test("courier login page exposes clear credentials fields", async ({ page }) => {
  await page.goto("/courier/login");
  await expect(page.getByRole("heading", { name: "تسجيل دخول المندوب" })).toBeVisible();
  await expect(page.getByLabel("اسم المستخدم")).toBeVisible();
  await expect(page.getByLabel("كلمة المرور")).toBeVisible();
  await capture(page, "03-courier-login");
});

test("admin login page opens", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByRole("heading", { name: "تسجيل دخول الإدارة" })).toBeVisible();
  await expect(page.getByLabel("البريد الإلكتروني")).toBeVisible();
  await expect(page.getByLabel("كلمة المرور")).toBeVisible();
  await capture(page, "04-admin-login");
});
