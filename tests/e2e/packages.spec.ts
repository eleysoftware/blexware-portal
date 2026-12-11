import { expect, test } from "@playwright/test";

import { newRunId, testDb } from "../helpers/db";

const AUTH_FILE = "tests/.auth/admin.json";

test("visitors find packages from the menu and see what's due now", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Packages & Pricing" }).click();
  await expect(page).toHaveURL(/\/packages$/);
  const card = page.getByTestId("package-website-digital-presence");
  await expect(card).toContainText("$750 to start");
  await page.getByRole("link", { name: "Get Started" }).first().click();
  await expect(page.getByRole("heading", { name: "Two ways to start your project" })).toBeVisible();
});

test("an admin's new package and price appear publicly, and hiding it removes it", async ({ browser }) => {
  const slug = `pw-pkg-${newRunId()}`;
  const admin = await (await browser.newContext({ storageState: AUTH_FILE })).newPage();
  const visitor = await (await browser.newContext()).newPage();
  try {
    await admin.goto("/admin/packages");
    await admin.getByRole("button", { name: "New package" }).click();
    await admin.getByLabel("Name", { exact: true }).fill("Playwright Test Package");
    await admin.getByLabel("Web address (slug)").fill(slug);
    await admin.getByLabel("Price (USD)").fill("2000");
    await admin.getByRole("checkbox", { name: "Deposit now, balance later" }).click();
    await expect(admin.getByTestId("package-payment-preview")).toContainText("$1,000 due now");
    await admin.getByRole("button", { name: "Save package" }).click();
    await expect(admin.getByTestId(`admin-package-${slug}`)).toBeVisible();

    await visitor.goto("/packages");
    await expect(visitor.getByTestId(`package-${slug}`)).toContainText("$2,000");

    await admin.getByRole("button", { name: "Edit Playwright Test Package" }).click();
    await admin.getByRole("switch", { name: "Show on the website" }).click();
    await admin.getByRole("button", { name: "Save package" }).click();
    await expect(admin.getByTestId(`admin-package-${slug}`)).toContainText("Hidden");

    await visitor.reload();
    await expect(visitor.getByTestId("package-website-digital-presence")).toBeVisible();
    await expect(visitor.getByTestId(`package-${slug}`)).toHaveCount(0);
  } finally {
    await testDb().from("service_packages").delete().eq("slug", slug);
  }
});
