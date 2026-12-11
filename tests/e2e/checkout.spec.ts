import { expect, test } from "@playwright/test";

import { cleanupByEmail, newRunId, playwrightEmail, testDb } from "../helpers/db";

test("guest starts a deposit checkout and lands on the payment page with the server-set amount", async ({ page }) => {
  const email = playwrightEmail(newRunId(), "checkout");
  try {
    await page.goto("/packages");
    await page.getByTestId("package-website-digital-presence").getByRole("link", { name: "Get started" }).click();
    await expect(page.getByRole("heading", { name: "Order summary" })).toBeVisible();
    await expect(page.getByTestId("checkout-summary")).toContainText("Due today$750");
    await expect(page.getByRole("button", { name: "Continue to payment" })).toBeEnabled();
    await page.getByLabel("Your name").fill("Checkout Tester");
    await page.getByLabel("Email").fill(email.toUpperCase());
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await expect(page).toHaveURL(/\/invoice\//, { timeout: 20_000 });
    await expect(page.getByText(/\$750/).first()).toBeVisible({ timeout: 20_000 });

    const { data: quote } = await testDb().from("quotes").select("id, contact_email").eq("contact_email", email).single();
    const { data: invoices } = await testDb().from("invoices").select("sequence, amount_cents, status").eq("quote_id", quote!.id).order("sequence");
    expect(invoices).toEqual([
      { sequence: 1, amount_cents: 75_000, status: expect.stringMatching(/sent|viewed/) },
      { sequence: 2, amount_cents: 75_000, status: "draft" },
    ]);
  } finally {
    await cleanupByEmail(email);
  }
});
