import { expect } from "@playwright/test";
import { normalizePackageRow, checkoutInvoicePlan } from "../../src/lib/packages";
import { assertSandboxPaymentTest } from "../../src/lib/orders";
import { newRunId, playwrightEmail, testDb, cleanupByEmail } from "./db";

/** Synthetic sandbox records only: never calls PayPal or changes live settings. */
export async function seedPackageOrder() {
  assertSandboxPaymentTest("sandbox");
  const db = testDb();
  const run = newRunId();
  const email = playwrightEmail(run, "package-order");
  const { data: row, error } = await db.from("service_packages").insert({ slug: `sandbox-package-${run}`, name: "Sandbox Website Package", category: "Test", summary: "Synthetic sandbox package scope", base_price_cents: 150_000, deposit_type: "percent", deposit_value: 50, payment_options: ["full", "deposit"], active: true }).select("*").single();
  expect(error).toBeNull();
  const pkg = normalizePackageRow(row as Record<string, unknown>);
  const { data: token, error: checkoutError } = await db.rpc("create_package_checkout", {
    p_package_id: pkg.id, p_snapshot: pkg, p_option: "deposit",
    p_contact: { contactName: "Sandbox Order Tester", contactEmail: email }, p_plan: checkoutInvoicePlan(pkg, "deposit"),
  });
  expect(checkoutError).toBeNull();
  const { data: invoice } = await db.from("invoices").select("*").eq("pay_token", token).single();
  const { data: order } = await db.from("orders").select("*").eq("quote_id", invoice!.quote_id).single();
  const paymentId = `sandbox_order_${run}`;
  const { error: attemptError } = await db.from("invoice_payments").insert({ invoice_id: invoice!.id, provider: "paypal", environment: "sandbox", provider_payment_id: paymentId, amount_cents: invoice!.amount_cents, currency: "usd", status: "created" });
  expect(attemptError).toBeNull();
  return { db, email, invoice: invoice!, order: order!, paymentId, packageId: pkg.id, cleanup: async () => { await cleanupByEmail(email); await db.from("service_packages").delete().eq("id", pkg.id); } };
}
export async function recordSandboxCapture(f: Awaited<ReturnType<typeof seedPackageOrder>>) {
  assertSandboxPaymentTest("sandbox");
  const result = await f.db.rpc("record_package_payment", { p_payment_id: f.paymentId, p_status: "succeeded", p_amount: f.invoice.amount_cents, p_transaction_id: `sandbox_capture_${f.paymentId}` });
  expect(result.error).toBeNull();
  return result.data;
}
