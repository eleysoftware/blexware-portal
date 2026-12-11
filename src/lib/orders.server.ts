import { adminDb, writeAudit } from "@/lib/blex.server";

/** Activation has its own transaction: payment success must survive kickoff failure. */
export async function activatePackageOrder(quoteId: string): Promise<{ activated: boolean; error?: string }> {
  const db = adminDb();
  const { data, error } = await db.rpc("activate_package_order", { p_quote_id: quoteId });
  if (!error) return { activated: data?.activated === true };
  // Do not expose provider or database internals in the admin/customer UI.
  console.error("[orders] activation failed", error.message);
  const message = "Payment recorded. Project kickoff needs administrator review; retry after checking the project.";
  const { error: flagError } = await db.from("orders").update({ status: "activation_failed", activation_error: message }).eq("quote_id", quoteId).is("activated_at", null);
  if (flagError) throw new Error(flagError.message);
  await writeAudit({ actorLabel: "payments", action: "order.activation_failed", entity: "quote", entityId: quoteId });
  return { activated: false, error: message };
}

export async function recordPackagePayment(input: { providerPaymentId: string; status: string; amountCents?: number; currency?: string; processorTransactionId?: string | null }) {
  if (input.currency) {
    const { data: attempt } = await adminDb().from("invoice_payments").select("currency").eq("provider_payment_id", input.providerPaymentId).maybeSingle();
    if (attempt && String(attempt.currency).toUpperCase() !== input.currency.toUpperCase()) throw new Error("Confirmed payment currency differs from the obligation");
  }
  const { data, error } = await adminDb().rpc("record_package_payment", {
    p_payment_id: input.providerPaymentId, p_status: input.status,
    p_amount: input.amountCents ?? null, p_transaction_id: input.processorTransactionId ?? null,
  });
  if (error) throw new Error(error.message);
  if (!data?.handled) return null;
  // Retry activation even when the capture itself was already applied.
  if (input.status === "succeeded") await activatePackageOrder(String(data.quoteId));
  return data as { handled: true; changed: boolean; quoteId: string; invoiceId: string; invoicePaymentId: string };
}
