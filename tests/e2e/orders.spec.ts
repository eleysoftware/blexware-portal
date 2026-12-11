import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, copyFileSync, writeFileSync, rmSync } from "node:fs";
import { seedPackageOrder, recordSandboxCapture } from "../helpers/package-order";
import { ensureTestAdmin, createConfirmedClient } from "../helpers/db";
import { TEST_CLIENT_PASSWORD } from "../helpers/env";

// Uses the preinstalled Python browser; no PayPal settings are read or changed.
test("sandbox capture activates a project through the admin exception retry and appears in the client portal", async () => {
  const f = await seedPackageOrder();
  const dir = `/tmp/browser/orders-${f.order.id}`;
  mkdirSync(dir,{recursive:true});
  try {
    await recordSandboxCapture(f);
    await f.db.from("orders").update({status:"activation_failed",activation_error:"Payment recorded. Test kickoff interruption; retry to resolve."}).eq("id",f.order.id);
    // A separate refund fixture proves the queue presents verified local history.
    const refundOrder = await seedPackageOrder();
    try {
      await recordSandboxCapture(refundOrder);
      const { data: attempt } = await f.db.from("invoice_payments").select("id").eq("provider_payment_id", refundOrder.paymentId).single();
      const refundId = `sandbox_browser_refund_${refundOrder.paymentId}`;
      await f.db.from("refunds").insert({ invoice_payment_id:attempt!.id, provider:"paypal",environment:"sandbox",provider_refund_id:refundId,status:"pending",amount_cents:25_000 });
      const refunded=await f.db.rpc("record_package_refund",{p_refund_id:refundId,p_status:"succeeded",p_amount:25_000}); expect(refunded.error).toBeNull();
    const admin = await ensureTestAdmin();
    await createConfirmedClient(f.email,TEST_CLIENT_PASSWORD);
    const fixture = `${dir}/fixture.json`;
    writeFileSync(fixture,JSON.stringify({admin,email:f.email,clientPassword:TEST_CLIENT_PASSWORD,orderId:f.order.id,quoteId:f.order.quote_id,refundOrderId:refundOrder.order.id}),{mode:0o600});
    copyFileSync("tests/e2e/orders.browser.py",`${dir}/check.py`);
    console.log(execFileSync("python3",[`${dir}/check.py`,fixture],{encoding:"utf8",timeout:180_000}));
    const { data: order } = await f.db.from("orders").select("status,amount_paid_cents").eq("id",f.order.id).single();
    expect(order).toEqual({status:"active",amount_paid_cents:75_000});
    const { data: milestones } = await f.db.from("project_milestones").select("id").eq("quote_id",f.order.quote_id);
    expect(milestones).toHaveLength(1);
    } finally { await refundOrder.cleanup(); }
  } finally { rmSync(`${dir}/fixture.json`,{force:true}); await f.cleanup(); }
});
