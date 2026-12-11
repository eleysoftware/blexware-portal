import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { seedPackageOrder, recordSandboxCapture } from "../helpers/package-order";
import { createConfirmedClient, newRunId, playwrightEmail, testDb } from "../helpers/db";
import { requiredEnv, TEST_CLIENT_PASSWORD } from "../helpers/env";
import { loadRevenueDashboard } from "../../src/lib/revenue.server";

test("dashboard totals move by exactly the seeded sandbox capture and refund", async () => {
  const db = testDb();
  const before = await loadRevenueDashboard(db, { includeTest: true });
  const f = await seedPackageOrder();
  try {
    await recordSandboxCapture(f);
    const { data: attempt } = await db.from("invoice_payments").select("id").eq("provider_payment_id", f.paymentId).single();
    const refundId = `sandbox_rcc_refund_${f.paymentId}`;
    await db.from("refunds").insert({ invoice_payment_id: attempt!.id, provider: "paypal", environment: "sandbox", provider_refund_id: refundId, status: "pending", amount_cents: 25_000 });
    expect((await db.rpc("record_package_refund", { p_refund_id: refundId, p_status: "succeeded", p_amount: 25_000 })).error).toBeNull();
    const after = await loadRevenueDashboard(db, { includeTest: true });
    expect(after.metrics.grossCapturedCents - before.metrics.grossCapturedCents).toBe(75_000);
    expect(after.metrics.refundsCents - before.metrics.refundsCents).toBe(25_000);
    expect(after.metrics.netCollectionsCents - before.metrics.netCollectionsCents).toBe(50_000);
    // The refund reopens $250 on the deposit invoice; the $750 draft balance is not yet receivable.
    expect(after.metrics.receivablesCents - before.metrics.receivablesCents).toBe(25_000);
    // Projects marked as test data never reach the real dashboard.
    await db.from("quotes").update({ is_test: true }).eq("id", f.order.quote_id);
    const real = await loadRevenueDashboard(db);
    expect(real.recentTransactions.some((t) => t.quoteId === f.order.quote_id)).toBe(false);
  } finally { await f.cleanup(); }
});

test("non-admins cannot read or write prospects", async () => {
  const email = playwrightEmail(newRunId(), "crm");
  await createConfirmedClient(email, TEST_CLIENT_PASSWORD);
  const db = testDb();
  const { data: seeded } = await db.from("prospects").insert({ name: "RLS probe" }).select("id").single();
  try {
    const client = createClient(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_PUBLISHABLE_KEY"), { auth: { persistSession: false } });
    expect((await client.auth.signInWithPassword({ email, password: TEST_CLIENT_PASSWORD })).error).toBeNull();
    const { data } = await client.from("prospects").select("id");
    expect(data ?? []).toHaveLength(0);
    const insert = await client.from("prospects").insert({ name: "Sneaky" });
    expect(insert.error).not.toBeNull();
  } finally {
    await db.from("prospects").delete().eq("id", seeded!.id);
    const { data: users } = await db.auth.admin.listUsers({ perPage: 1000 });
    const u = users?.users.find((x) => x.email === email);
    if (u) await db.auth.admin.deleteUser(u.id);
  }
});
