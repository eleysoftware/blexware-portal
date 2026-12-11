import { expect, test } from "@playwright/test";
import { setRuntimeOverrides } from "../../src/config/env";
import { createPaypalProvider } from "../../src/lib/payments/paypal.provider.server";

// All requests are intercepted in this test process. Only sandbox URLs are allowed.
test("sandbox signature verification maps Orders v2 capture to the original order", async () => {
  const previousFetch = globalThis.fetch;
  setRuntimeOverrides({ PAYPAL_SANDBOX_CLIENT_ID: "sandbox-fixture-client", PAYPAL_SANDBOX_CLIENT_SECRET: "sandbox-fixture-secret", PAYPAL_SANDBOX_WEBHOOK_ID: "sandbox-fixture-webhook" });
  const seen: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input); seen.push(url);
    expect(url).toMatch(/^https:\/\/api-m\.sandbox\.paypal\.com\//);
    if (url.endsWith("/v1/oauth2/token")) return Response.json({ access_token: "sandbox-fixture-token", expires_in: 3600 });
    expect(JSON.parse(String(init?.body)).webhook_id).toBe("sandbox-fixture-webhook");
    return Response.json({ verification_status: "SUCCESS" });
  };
  try {
    const request = new Request("http://localhost/api/public/paypal/webhook", { method: "POST", headers: { "paypal-auth-algo": "SHA256withRSA", "paypal-cert-url": "https://sandbox.paypal.com/cert", "paypal-transmission-id": "sandbox-transmission", "paypal-transmission-sig": "sandbox-signature", "paypal-transmission-time": "2026-12-11T18:00:00Z" }, body: JSON.stringify({ id: "sandbox-event", event_type: "PAYMENT.CAPTURE.COMPLETED", resource: { id: "sandbox-capture", amount: { value: "750.00", currency_code: "USD" }, supplementary_data: { related_ids: { order_id: "sandbox-order" } } } }) });
    const result = await createPaypalProvider("sandbox").parseWebhook(request);
    expect(result).toEqual({ kind: "payment", providerPaymentId: "sandbox-order", status: "succeeded", amountCents: 75_000, currency: "USD", processorTransactionId: "sandbox-capture" });
    expect(seen).toContain("https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature");
  } finally { globalThis.fetch = previousFetch; setRuntimeOverrides({}); }
});
test("missing signature is rejected without contacting PayPal", async () => {
  setRuntimeOverrides({ PAYPAL_SANDBOX_CLIENT_ID: "sandbox-fixture-client", PAYPAL_SANDBOX_CLIENT_SECRET: "sandbox-fixture-secret", PAYPAL_SANDBOX_WEBHOOK_ID: "sandbox-fixture-webhook" });
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("No payment network allowed"); };
  try { await expect(createPaypalProvider("sandbox").parseWebhook(new Request("http://localhost/webhook", { method: "POST", body: "{}" }))).rejects.toThrow("Missing PayPal webhook signature"); }
  finally { globalThis.fetch = previousFetch; setRuntimeOverrides({}); }
});
test("a rejected sandbox signature never becomes a payment event", async () => {
  setRuntimeOverrides({ PAYPAL_SANDBOX_CLIENT_ID: "sandbox-fixture-client", PAYPAL_SANDBOX_CLIENT_SECRET: "sandbox-fixture-secret", PAYPAL_SANDBOX_WEBHOOK_ID: "sandbox-fixture-webhook" });
  const previousFetch=globalThis.fetch;
  globalThis.fetch=async (input) => {
    expect(String(input)).toMatch(/^https:\/\/api-m\.sandbox\.paypal\.com\//);
    return String(input).endsWith("/v1/oauth2/token") ? Response.json({access_token:"sandbox-token",expires_in:3600}) : Response.json({verification_status:"FAILURE"});
  };
  try {
    const r=new Request("http://localhost/webhook",{method:"POST",headers:{"paypal-auth-algo":"SHA256withRSA","paypal-cert-url":"https://sandbox.paypal.com/cert","paypal-transmission-id":"sandbox-id","paypal-transmission-sig":"bad-signature","paypal-transmission-time":"2026-12-11T18:00:00Z"},body:JSON.stringify({id:"sandbox-invalid",event_type:"PAYMENT.CAPTURE.COMPLETED"})});
    await expect(createPaypalProvider("sandbox").parseWebhook(r)).rejects.toThrow("Invalid PayPal webhook signature");
  }finally{globalThis.fetch=previousFetch;setRuntimeOverrides({});}
});
