import { expect, test } from "@playwright/test";

import { depositCents, packageInputSchema, parseAddOnLines, paymentPlan } from "../../src/lib/packages";

const website = {
  base_price_cents: 150_000,
  deposit_type: "percent" as const,
  deposit_value: 50,
  payment_options: ["full", "deposit"] as ("full" | "deposit" | "custom")[],
  requires_custom_quote: false,
};

test("full payment charges the whole price now with nothing remaining", () => {
  expect(paymentPlan(website, "full")).toMatchObject({ dueNowCents: 150_000, remainingCents: 0, payableOnline: true });
});

test("a 50% deposit on $1,500 is $750 now and $750 later", () => {
  expect(paymentPlan(website, "deposit")).toMatchObject({ dueNowCents: 75_000, remainingCents: 75_000 });
});

test("a fixed deposit never exceeds the price", () => {
  expect(depositCents({ base_price_cents: 50_000, deposit_type: "fixed", deposit_value: 90_000 })).toBe(50_000);
});

test("percent deposits round to the nearest cent", () => {
  expect(depositCents({ base_price_cents: 99_999, deposit_type: "percent", deposit_value: 33 })).toBe(33_000);
});

test("a payment option the package doesn't offer is refused", () => {
  expect(() => paymentPlan({ ...website, payment_options: ["full"] }, "deposit")).toThrow(/isn't available/);
});

test("custom-quote packages are never payable online", () => {
  expect(paymentPlan({ ...website, requires_custom_quote: true }, "full")).toMatchObject({ dueNowCents: 0, payableOnline: false });
});

test("add-on lines parse dollars into cents", () => {
  expect(parseAddOnLines("Extra page | 250\n\nLogo refresh | $1,200.50")).toEqual([
    { name: "Extra page", price_cents: 25_000 },
    { name: "Logo refresh", price_cents: 120_050 },
  ]);
  expect(() => parseAddOnLines("Broken | abc")).toThrow();
});

test("package validation rejects a percent deposit over 100%", () => {
  const base = {
    slug: "x-pkg", name: "X pkg", category: "Web", summary: "", description: null, features: [], deliverables: [],
    base_price_cents: 1000, price_is_starting_at: false, active: true, featured: false, display_order: 1,
    delivery_timeframe: null, payment_options: ["deposit"], deposit_type: "percent", deposit_value: 150,
    payment_terms: null, requires_custom_quote: false, add_ons: [],
  };
  expect(packageInputSchema.safeParse(base).success).toBe(false);
  expect(packageInputSchema.safeParse({ ...base, deposit_value: 50 }).success).toBe(true);
  expect(packageInputSchema.safeParse({ ...base, payment_options: [] }).success).toBe(false);
});
