import { expect, test } from "@playwright/test";

import { checkoutInputSchema, checkoutInvoicePlan, normalizeCheckoutEmail } from "../../src/lib/packages";

const website = {
  name: "Website",
  base_price_cents: 150_000,
  deposit_type: "percent" as const,
  deposit_value: 50,
  payment_options: ["full", "deposit"] as ("full" | "deposit" | "custom")[],
  requires_custom_quote: false,
};

test("a deposit checkout invoices $750 now and a $750 balance later", () => {
  expect(checkoutInvoicePlan(website, "deposit").map((r) => [r.sequence, r.amountCents, r.payNow])).toEqual([
    [1, 75_000, true],
    [2, 75_000, false],
  ]);
});

test("paying in full creates one invoice for the whole price", () => {
  expect(checkoutInvoicePlan(website, "full").map((r) => r.amountCents)).toEqual([150_000]);
});

test("a full-only package refuses a deposit checkout", () => {
  expect(() => checkoutInvoicePlan({ ...website, payment_options: ["full"] }, "deposit")).toThrow();
});

test("custom-quote packages cannot be bought online", () => {
  expect(() => checkoutInvoicePlan({ ...website, requires_custom_quote: true }, "full")).toThrow();
});

test("checkout emails are matched case- and space-insensitively", () => {
  expect(normalizeCheckoutEmail("  Jane@Example.COM ")).toBe("jane@example.com");
  expect(checkoutInputSchema.parse({ slug: "x", option: "full", contactName: "Jane", contactEmail: " A@B.co " }).contactEmail).toBe("a@b.co");
});

test("checkout input carries no amount, so the browser can't set the price", () => {
  const parsed = checkoutInputSchema.parse({ slug: "x", option: "full", contactName: "Jane", contactEmail: "a@b.co", amountCents: 1 });
  expect("amountCents" in parsed).toBe(false);
});
