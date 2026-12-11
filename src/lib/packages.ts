// Client-safe service catalog types, validation and pricing rules.
// Amounts are always integer cents; the server recomputes every amount from
// the stored package, never from the browser.
import { z } from "zod";

export const PAYMENT_OPTIONS = ["full", "deposit", "custom"] as const;
export type PaymentOption = (typeof PAYMENT_OPTIONS)[number];

export const PAYMENT_OPTION_LABELS: Record<PaymentOption, string> = {
  full: "Pay in full",
  deposit: "Deposit now, balance later",
  custom: "Custom payment terms",
};

export type AddOn = { name: string; price_cents: number };

export type ServicePackage = {
  id: string;
  slug: string;
  name: string;
  category: string;
  summary: string;
  description: string | null;
  features: string[];
  deliverables: string[];
  base_price_cents: number;
  price_is_starting_at: boolean;
  active: boolean;
  featured: boolean;
  display_order: number;
  delivery_timeframe: string | null;
  payment_options: PaymentOption[];
  deposit_type: "percent" | "fixed";
  deposit_value: number;
  payment_terms: string | null;
  requires_custom_quote: boolean;
  add_ons: AddOn[];
};

/** Deposit in cents for a package. Percent deposits round to the nearest cent and never exceed the price. */
export function depositCents(pkg: Pick<ServicePackage, "base_price_cents" | "deposit_type" | "deposit_value">): number {
  const base = Math.max(0, Math.round(pkg.base_price_cents));
  const raw =
    pkg.deposit_type === "fixed"
      ? Math.round(pkg.deposit_value)
      : Math.round((base * Math.min(100, Math.max(0, pkg.deposit_value))) / 100);
  return Math.min(base, Math.max(0, raw));
}

export type PaymentPlan = {
  option: PaymentOption;
  totalCents: number;
  dueNowCents: number;
  remainingCents: number;
  payableOnline: boolean;
};

/** What the customer owes now and later for a chosen arrangement. Throws when the package doesn't offer it. */
export function paymentPlan(
  pkg: Pick<ServicePackage, "base_price_cents" | "deposit_type" | "deposit_value" | "payment_options" | "requires_custom_quote">,
  option: PaymentOption,
): PaymentPlan {
  if (!pkg.payment_options.includes(option)) {
    throw new Error("This payment option isn't available for this package.");
  }
  const totalCents = Math.max(0, Math.round(pkg.base_price_cents));
  if (pkg.requires_custom_quote || option === "custom") {
    return { option, totalCents, dueNowCents: 0, remainingCents: totalCents, payableOnline: false };
  }
  const dueNowCents = option === "full" ? totalCents : depositCents(pkg);
  return { option, totalCents, dueNowCents, remainingCents: totalCents - dueNowCents, payableOnline: dueNowCents > 0 };
}

export function describeDeposit(pkg: Pick<ServicePackage, "base_price_cents" | "deposit_type" | "deposit_value">): string {
  return pkg.deposit_type === "percent" ? `${pkg.deposit_value}% deposit` : "Fixed deposit";
}

/** Parses admin "Name | 250" lines (dollars) into add-ons; blank lines are skipped. */
export function parseAddOnLines(text: string): AddOn[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = "", price = "0"] = line.split("|").map((part) => part.trim());
      const dollars = Number(price.replace(/[$,]/g, ""));
      if (!name || !Number.isFinite(dollars) || dollars < 0) {
        throw new Error(`Add-on "${line}" should look like "Name | 250".`);
      }
      return { name, price_cents: Math.round(dollars * 100) };
    });
}

export function formatAddOnLines(addOns: AddOn[]): string {
  return addOns.map((a) => `${a.name} | ${(a.price_cents / 100).toFixed(2).replace(/\.00$/, "")}`).join("\n");
}

const lines = z.array(z.string().trim().min(1).max(200)).max(30);

export const packageInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes."),
    name: z.string().trim().min(2).max(120),
    category: z.string().trim().min(1).max(60),
    summary: z.string().trim().max(400),
    description: z.string().trim().max(4000).nullable(),
    features: lines,
    deliverables: lines,
    base_price_cents: z.number().int().min(0).max(100_000_000),
    price_is_starting_at: z.boolean(),
    active: z.boolean(),
    featured: z.boolean(),
    display_order: z.number().int().min(0).max(1000),
    delivery_timeframe: z.string().trim().max(80).nullable(),
    payment_options: z.array(z.enum(PAYMENT_OPTIONS)).min(1, "Choose at least one payment option."),
    deposit_type: z.enum(["percent", "fixed"]),
    deposit_value: z.number().int().min(0),
    payment_terms: z.string().trim().max(1000).nullable(),
    requires_custom_quote: z.boolean(),
    add_ons: z.array(z.object({ name: z.string().trim().min(1).max(120), price_cents: z.number().int().min(0) })).max(20),
  })
  .superRefine((v, ctx) => {
    if (v.deposit_type === "percent" && v.deposit_value > 100) {
      ctx.addIssue({ code: "custom", path: ["deposit_value"], message: "A percent deposit can't exceed 100%." });
    }
    if (v.deposit_type === "fixed" && v.deposit_value > v.base_price_cents) {
      ctx.addIssue({ code: "custom", path: ["deposit_value"], message: "The deposit can't exceed the price." });
    }
  });

export type PackageInput = z.infer<typeof packageInputSchema>;

export function formatPackagePrice(pkg: Pick<ServicePackage, "base_price_cents" | "price_is_starting_at">): string {
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(
    pkg.base_price_cents / 100,
  );
  return pkg.price_is_starting_at ? `Starting at ${amount}` : amount;
}

export function normalizePackageRow(row: Record<string, unknown>): ServicePackage {
  const r = row as unknown as ServicePackage & { add_ons: unknown; base_price_cents: number | string; deposit_value: number | string };
  return {
    ...r,
    base_price_cents: Number(r.base_price_cents),
    deposit_value: Number(r.deposit_value),
    add_ons: Array.isArray(r.add_ons) ? (r.add_ons as AddOn[]) : [],
  };
}

/** Checkout emails are trimmed and lower-cased so guests match existing customers and portal accounts. */
export function normalizeCheckoutEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const checkoutInputSchema = z.object({
  slug: z.string().trim().min(1).max(120),
  option: z.enum(["full", "deposit"]),
  contactName: z.string().trim().min(2, "Enter your name").max(120),
  contactEmail: z.string().trim().email("Enter a valid email address").max(254).transform(normalizeCheckoutEmail),
  company: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(2000).optional(),
});
export type CheckoutInput = z.input<typeof checkoutInputSchema>;

export type CheckoutInvoicePlan = { sequence: number; amountCents: number; label: string; payNow: boolean };

/** Invoices a package purchase creates: the amount due now, then any balance. Always recomputed from the stored package. */
export function checkoutInvoicePlan(
  pkg: Pick<ServicePackage, "name" | "base_price_cents" | "deposit_type" | "deposit_value" | "payment_options" | "requires_custom_quote">,
  option: "full" | "deposit",
): CheckoutInvoicePlan[] {
  const plan = paymentPlan(pkg, option);
  if (!plan.payableOnline) throw new Error("This package needs a custom quote before payment.");
  const rows: CheckoutInvoicePlan[] = [
    {
      sequence: 1,
      amountCents: plan.dueNowCents,
      label: option === "full" ? `${pkg.name} — paid in full` : `${pkg.name} — deposit`,
      payNow: true,
    },
  ];
  if (plan.remainingCents > 0) {
    rows.push({ sequence: 2, amountCents: plan.remainingCents, label: `${pkg.name} — balance`, payNow: false });
  }
  return rows;
}
