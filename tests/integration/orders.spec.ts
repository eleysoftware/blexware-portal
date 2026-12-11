import { expect, test } from "@playwright/test";
import { seedPackageOrder, recordSandboxCapture } from "../helpers/package-order";

test("sandbox capture and concurrent replays credit once and activate one kickoff", async () => {
  const f = await seedPackageOrder();
  try {
    const before = await f.db.rpc("activate_package_order", { p_quote_id: f.order.quote_id });
    expect(before.data.activated).toBe(false);
    await Promise.all([recordSandboxCapture(f),recordSandboxCapture(f)]);
    const activated = await Promise.all([1,2].map(() => f.db.rpc("activate_package_order", { p_quote_id: f.order.quote_id })));
    expect(activated.every((r) => r.error === null && r.data.activated)).toBe(true);
    const { data: order } = await f.db.from("orders").select("*").eq("id",f.order.id).single();
    expect(Number(order!.amount_paid_cents)).toBe(75_000);
    expect(order!.status).toBe("active");
    const { data: milestones } = await f.db.from("project_milestones").select("id").eq("quote_id",f.order.quote_id);
    expect(milestones).toHaveLength(1);
    const { data: balance } = await f.db.from("invoices").select("status,amount_cents").eq("quote_id",f.order.quote_id).eq("sequence",2).single();
    expect(balance).toEqual({ status:"draft", amount_cents:75_000 });
  } finally { await f.cleanup(); }
});
test("order price and scope cannot be overwritten", async () => {
  const f = await seedPackageOrder();
  try {
    const catalogEdit = await f.db.from("service_packages").update({ base_price_cents:999_000,summary:"Revised test catalog scope" }).eq("id",f.packageId);
    expect(catalogEdit.error).toBeNull();
    const changed = await f.db.from("orders").update({ total_cents:1,package_snapshot:{ name:"Edited catalog" } }).eq("id",f.order.id);
    expect(changed.error?.message).toContain("immutable");
    const { data } = await f.db.from("orders").select("total_cents,package_snapshot").eq("id",f.order.id).single();
    expect(Number(data!.total_cents)).toBe(150_000);
    expect(data!.package_snapshot).toEqual(f.order.package_snapshot);
  } finally { await f.cleanup(); }
});
test("capture remains recorded when archived project kickoff fails, and can retry", async () => {
  const f = await seedPackageOrder();
  try {
    await f.db.from("quotes").update({ deleted_at:new Date().toISOString() }).eq("id",f.order.quote_id);
    await recordSandboxCapture(f);
    const failed = await f.db.rpc("activate_package_order",{ p_quote_id:f.order.quote_id });
    expect(failed.error).not.toBeNull();
    const { data: invoice } = await f.db.from("invoices").select("status,amount_paid_cents").eq("id",f.invoice.id).single();
    expect(invoice).toEqual({ status:"paid", amount_paid_cents:75_000 });
    await f.db.from("quotes").update({ deleted_at:null }).eq("id",f.order.quote_id);
    const retry = await f.db.rpc("activate_package_order",{ p_quote_id:f.order.quote_id });
    expect(retry.error).toBeNull(); expect(retry.data.activated).toBe(true);
  } finally { await f.cleanup(); }
});
test("sandbox refund replays do not subtract twice, and stale capture does not undo refund", async () => {
  const f = await seedPackageOrder();
  try {
    await recordSandboxCapture(f);
    const { data: attempt } = await f.db.from("invoice_payments").select("id").eq("provider_payment_id",f.paymentId).single();
    const refundId = `sandbox-refund-${f.paymentId}`;
    await f.db.from("refunds").insert({ invoice_payment_id:attempt!.id, amount_cents:25_000,provider:"paypal",environment:"sandbox",provider_refund_id:refundId,status:"pending" });
    for (let n=0;n<2;n++) {
      const r=await f.db.rpc("record_package_refund",{p_refund_id:refundId,p_status:"succeeded",p_amount:25_000}); expect(r.error).toBeNull();
    }
    await recordSandboxCapture(f);
    const { data: order } = await f.db.from("orders").select("amount_paid_cents,payment_status").eq("id",f.order.id).single();
    expect(order).toEqual({amount_paid_cents:50_000,payment_status:"partially_refunded"});
  } finally { await f.cleanup(); }
});
test("unsigned PayPal notification is rejected without using payment settings", async ({ request }) => {
  const result=await request.post("/api/public/paypal/webhook",{data:{id:"sandbox-unsigned",event_type:"PAYMENT.CAPTURE.COMPLETED"}});
  expect(result.status()).toBe(400);
});

test("pay-full-project capture settles the draft balance, and reversal replay debits once", async () => {
  const f=await seedPackageOrder();
  try {
    await f.db.from("invoice_payments").update({amount_cents:150_000}).eq("provider_payment_id",f.paymentId);
    const full=await f.db.rpc("record_package_payment",{p_payment_id:f.paymentId,p_status:"succeeded",p_amount:150_000}); expect(full.error).toBeNull();
    const {data:invoices}=await f.db.from("invoices").select("status,amount_paid_cents").eq("quote_id",f.order.quote_id);
    expect(invoices).toHaveLength(2); expect(invoices?.every((i)=>i.status==="paid"&&Number(i.amount_paid_cents)===75_000)).toBe(true);
    for(let n=0;n<2;n++){ const r=await f.db.rpc("record_package_payment",{p_payment_id:f.paymentId,p_status:"disputed"});expect(r.error).toBeNull(); }
    const {data:order}=await f.db.from("orders").select("amount_paid_cents,payment_status").eq("id",f.order.id).single();
    expect(order).toEqual({amount_paid_cents:0,payment_status:"reversed"});
  }finally{await f.cleanup();}
});
test("the balance uses the normal second invoice and keeps one activated project", async () => {
  const f=await seedPackageOrder();
  try{
    await recordSandboxCapture(f); await f.db.rpc("activate_package_order",{p_quote_id:f.order.quote_id});
    const {data:balance}=await f.db.from("invoices").select("id").eq("quote_id",f.order.quote_id).eq("sequence",2).single();
    const id=`sandbox_balance_${f.paymentId}`;
    await f.db.from("invoice_payments").insert({invoice_id:balance!.id,provider:"paypal",environment:"sandbox",provider_payment_id:id,amount_cents:75_000,currency:"usd",status:"created"});
    const payment=await f.db.rpc("record_package_payment",{p_payment_id:id,p_status:"succeeded",p_amount:75_000});expect(payment.error).toBeNull();
    await f.db.rpc("activate_package_order",{p_quote_id:f.order.quote_id});
    const {data:order}=await f.db.from("orders").select("amount_paid_cents,status").eq("id",f.order.id).single();
    expect(order).toEqual({amount_paid_cents:150_000,status:"active"});
    const {data:milestones}=await f.db.from("project_milestones").select("id").eq("quote_id",f.order.quote_id);expect(milestones).toHaveLength(1);
  }finally{await f.cleanup();}
});
