// Server-only invoicing helpers. Payments are processor-agnostic: everything
// goes through PaymentService (Hyperswitch), never a processor SDK.
import { adminDb, writeAudit } from "@/lib/blex.server";
import { paymentPlanToInvoiceEntries, buildPaymentPlan } from "@/lib/documents/compose";
import { formatMoney } from "@/lib/documents/types";
import type { PaymentPlan, ProjectDocument } from "@/lib/documents/types";
import { isOutOfCredits } from "@/lib/email-failure";
import { emailInvoice, emailInvoiceReminder, siteUrl } from "@/lib/engagement-email.server";
import { subscriptionReminderSms } from "@/lib/subscription-copy";
import { isBusinessDayDue } from "@/lib/business-days";
import { secondaryEmailCc } from "@/lib/collaborators";

/** Builds the invoice schedule from the agreement's payment plan. */
export async function createInvoiceSchedule(
  agreementId: string,
  options: { firstDueDate?: string | null } = {},
) {
  const db = adminDb();
  const { data: agreement } = await db
    .from("agreements")
    .select("id, quote_id, total_cents, doc, created_at")
    .eq("id", agreementId)
    .maybeSingle();
  if (!agreement) throw new Error("Agreement not found");

  const totalCents = Number(agreement.total_cents);
  const stored = (agreement.doc as ProjectDocument | null)?.paymentPlan;
  const paymentPlan: PaymentPlan = stored?.rows?.length ? stored : buildPaymentPlan("installments", totalCents);
  const { data: existing } = await db
    .from("invoices")
    .select("id, sequence, scheduled_send_at")
    .eq("agreement_id", agreementId)
    .order("sequence");
  const firstScheduled = existing?.find((row) => Number(row.sequence) === 1)?.scheduled_send_at;
  const anchor = firstScheduled
    ? new Date(firstScheduled as string)
    : new Date(agreement.created_at as string);
  const plan = paymentPlanToInvoiceEntries(paymentPlan, anchor);
  const existingSequences = new Set((existing ?? []).map((row) => Number(row.sequence)));
  const rows = plan.filter((entry) => !existingSequences.has(entry.sequence)).map((entry) => ({
    quote_id: agreement.quote_id,
    agreement_id: agreement.id,
    sequence: entry.sequence,
    amount_cents: entry.amountCents,
    due_date: entry.sequence === 1 && options.firstDueDate ? options.firstDueDate : entry.dueDate,
    scheduled_send_at: entry.scheduledSendAt,
    status: "scheduled",
  }));

  const { data: inserted, error } = rows.length
    ? await db.from("invoices").insert(rows).select("id, sequence")
    : { data: [], error: null };
  if (error) throw new Error(error.message);

  await db.from("quotes").update({ status: "invoicing" }).eq("id", agreement.quote_id);

  for (const entry of plan.filter((item) => item.send === "on_sign" && !existingSequences.has(item.sequence))) {
    const row = (inserted ?? []).find((invoice) => invoice.sequence === entry.sequence);
    if (row) await dispatchInvoice(row.id as string);
  }

  return { created: rows.length };
}

export type ProjectPaymentSummary = {
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  remainingInvoices: number;
  installments: Array<{
    sequence: number;
    amountCents: number;
    paidCents: number;
    balanceCents: number;
    status: string;
    scheduledSendAt: string | null;
    dueDate: string | null;
    issued: boolean;
  }>;
};

/** Reconciles the contractual payment plan with issued and scheduled invoice rows. */
export async function getProjectPaymentSummary(quoteId: string): Promise<ProjectPaymentSummary> {
  const db = adminDb();
  const [{ data: agreement }, { data: invoiceRows }] = await Promise.all([
    db
      .from("agreements")
      .select("id, total_cents, doc, created_at")
      .eq("quote_id", quoteId)
      .neq("status", "void")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("invoices")
      .select("sequence, amount_cents, amount_paid_cents, status, scheduled_send_at, due_date, sent_at")
      .eq("quote_id", quoteId)
      .not("status", "in", "(void,cancelled)")
      .order("sequence"),
  ]);

  const invoices = (invoiceRows ?? []) as InvoiceRow[];
  const totalCents = agreement
    ? Number(agreement.total_cents)
    : invoices.reduce((sum, row) => sum + Number(row["amount_cents"]), 0);
  const storedPlan = (agreement?.doc as ProjectDocument | null)?.paymentPlan;
  const firstScheduled = invoices.find((row) => Number(row["sequence"]) === 1)?.["scheduled_send_at"];
  const anchorValue = firstScheduled ?? agreement?.created_at ?? new Date().toISOString();
  const plan = storedPlan?.rows?.length
    ? paymentPlanToInvoiceEntries(storedPlan, new Date(String(anchorValue)))
    : invoices.map((row) => ({
        sequence: Number(row["sequence"]),
        amountCents: Number(row["amount_cents"]),
        dueDate: (row["due_date"] as string | null) ?? null,
        scheduledSendAt: (row["scheduled_send_at"] as string | null) ?? null,
        send: "manual" as const,
        label: `Invoice ${String(row["sequence"])}`,
      }));
  const bySequence = new Map(invoices.map((row) => [Number(row["sequence"]), row]));
  const installments = plan.map((entry) => {
    const row = bySequence.get(entry.sequence);
    const amountCents = row ? Number(row["amount_cents"]) : entry.amountCents;
    const paidCents = row ? Number(row["amount_paid_cents"] ?? 0) : 0;
    const status = row ? String(row["status"]) : "scheduled";
    return {
      sequence: entry.sequence,
      amountCents,
      paidCents,
      balanceCents: Math.max(0, amountCents - paidCents),
      status,
      scheduledSendAt: row
        ? ((row["scheduled_send_at"] as string | null) ?? null)
        : entry.scheduledSendAt,
      dueDate: row ? ((row["due_date"] as string | null) ?? null) : entry.dueDate,
      issued: Boolean(row && status !== "scheduled"),
    };
  });
  const paidCents = installments.reduce((sum, row) => sum + row.paidCents, 0);
  return {
    totalCents,
    paidCents,
    balanceCents: Math.max(0, totalCents - paidCents),
    remainingInvoices: installments.filter((row) => row.balanceCents > 0).length,
    installments,
  };
}

/**
 * Marks checkout attempts the client abandoned (never reached the gateway, or
 * stalled awaiting customer action) as expired so the admin ledger stays clean.
 * Money is never touched — only `created`/`action_required` rows older than 30
 * minutes are affected, so in-flight checkouts are left alone.
 */
export async function expireStaleAttempts(quoteId: string) {
  const db = adminDb();
  const { data: invoices } = await db.from("invoices").select("id").eq("quote_id", quoteId);
  const ids = (invoices ?? []).map((row) => row.id as string);
  if (!ids.length) return { expired: 0 };

  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { data: expired } = await db
    .from("invoice_payments")
    .update({ status: "expired" })
    .in("invoice_id", ids)
    .in("status", ["created", "action_required"])
    .lt("created_at", cutoff)
    .select("id");

  return { expired: expired?.length ?? 0 };
}

/** Repairs a partially-created schedule without changing existing invoices. */

export async function ensureInvoiceScheduleForQuote(quoteId: string) {
  const db = adminDb();
  const [{ data: agreement }, { count: existingInvoiceCount }] = await Promise.all([
    db
    .from("agreements")
    .select("id")
    .eq("quote_id", quoteId)
    .eq("status", "signed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle(),
    db.from("invoices").select("id", { count: "exact", head: true }).eq("quote_id", quoteId),
  ]);
  // Repair only projects whose invoice lifecycle has already started. Initial
  // schedule creation remains the explicit countersign action.
  return agreement && (existingInvoiceCount ?? 0) > 0
    ? createInvoiceSchedule(agreement.id as string)
    : { created: 0 };
}

/**
 * Applies delivery bookkeeping columns, tolerating a database that has not yet
 * run migration 012 (the columns are additive and optional).
 */
async function patchInvoiceDelivery(invoiceId: string, patch: Record<string, unknown>) {
  const db = adminDb();
  const { error } = await db.from("invoices").update(patch as never).eq("id", invoiceId);
  if (!error) return;
  const fallback = { ...patch };
  delete fallback["delivery_error"];
  delete fallback["delivery_attempted_at"];
  if (!Object.keys(fallback).length) return;
  await db.from("invoices").update(fallback as never).eq("id", invoiceId);
}

/**
 * Subscription bills get their own wording. Returns null for normal invoices.
 * A bill is a renewal when an earlier bill exists for the same subscription.
 */
async function subscriptionBillContext(invoiceId: string, subscriptionId: string | null) {
  if (!subscriptionId) return null;
  const db = adminDb();
  const [{ data: sub }, { data: me }] = await Promise.all([
    db.from("subscriptions").select("service_name").eq("id", subscriptionId).maybeSingle(),
    db.from("invoices").select("created_at").eq("id", invoiceId).maybeSingle(),
  ]);
  let renewal = false;
  if (me?.created_at) {
    const { count } = await db
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("subscription_id", subscriptionId)
      .lt("created_at", me.created_at as string);
    renewal = (count ?? 0) > 0;
  }
  return { serviceName: String(sub?.service_name ?? "Web Hosting"), renewal };
}

/** Emails the client a pay link, and only then marks the invoice as sent. */
export async function dispatchInvoice(invoiceId: string) {
  const db = adminDb();
  const { data: invoice } = await db
    .from("invoices")
    .select("id, quote_id, agreement_id, invoice_number, sequence, amount_cents, due_date, pay_token, status, subscription_id")
    .eq("id", invoiceId)
    .maybeSingle();
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status === "paid" || invoice.status === "void")
    return { emailed: false, reason: "This invoice is already settled or void." as string | null };
  const subscription = await subscriptionBillContext(invoice.id as string, (invoice.subscription_id as string | null) ?? null);

  const { data: quote } = await db
    .from("quotes")
    .select("contact_name, contact_email, secondary_emails")
    .eq("id", invoice.quote_id)
    .maybeSingle();
  if (!quote) throw new Error("Quote not found");

  const now = new Date().toISOString();
  const result = await emailInvoice({
    to: quote.contact_email as string,
    cc: secondaryEmailCc(quote),
    name: quote.contact_name as string,
    invoiceNumber: invoice.invoice_number as string,
    amountCents: Number(invoice.amount_cents),
    dueDate: (invoice.due_date as string | null) ?? null,
    url: `${siteUrl()}/invoice/${invoice.pay_token as string}`,
    first: Number(invoice.sequence) === 1,
    subscription,
  });

  // The invoice only becomes "sent" when the provider accepted the message, so
  // a silent delivery failure can never look like a delivered bill.
  await patchInvoiceDelivery(
    invoice.id as string,
    result.sent
      ? {
          status: "sent",
          sent_at: now,
          issue_date: now.slice(0, 10),
          delivery_error: null,
          delivery_attempted_at: now,
        }
      : { delivery_error: result.reason ?? "unknown error", delivery_attempted_at: now },
  );

  await renderInvoiceDocument(invoice.id as string);

  await writeAudit({
    actorLabel: "system",
    action: result.sent ? "invoice.sent" : "invoice.delivery_failed",
    entity: "quote",
    entityId: invoice.quote_id as string,
    metadata: {
      invoice: invoice.invoice_number,
      emailed: result.sent,
      reason: result.sent ? null : (result.reason ?? null),
    },
  });

  return { emailed: result.sent, reason: result.sent ? null : (result.reason ?? "unknown error") };
}

/**
 * Renders the formatted invoice letter (PDF + Word) into the documents bucket.
 * Called when an invoice is sent and again when a payment lands, so downloads
 * always reflect the current paid/balance state.
 */
export async function renderInvoiceDocument(invoiceId: string) {
  const db = adminDb();
  const { data: invoice } = await db.from("invoices").select("*").eq("id", invoiceId).maybeSingle();
  if (!invoice) return;

  const [{ data: quote }, agreementResult, { count }] = await Promise.all([
    db
      .from("quotes")
      .select("contact_name, contact_email, secondary_emails, company, quote_number")
      .eq("id", invoice.quote_id as string)
      .maybeSingle(),
    invoice.agreement_id
      ? db
          .from("agreements")
          .select("agreement_number, total_cents")
          .eq("id", invoice.agreement_id as string)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    db
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("quote_id", invoice.quote_id as string)
      .not("status", "eq", "void"),
  ]);
  if (!quote) return;

  const { buildInvoiceDoc } = await import("@/lib/documents/compose");
  const { storeDocument } = await import("@/lib/document-storage.server");
  const lineItems = Array.isArray(invoice["line_items"])
    ? (invoice["line_items"] as { label: string; amountCents: number; note?: string }[])
    : [];
  const subscriptionServiceName = invoice["subscription_id"]
    ? ((await subscriptionBillContext(invoice.id as string, invoice["subscription_id"] as string))?.serviceName ?? null)
    : null;
  const doc = buildInvoiceDoc({
    subscriptionServiceName,
    invoice: invoice as never,
    quote: quote as never,
    agreement: (agreementResult.data ?? null) as never,
    invoiceCount: count ?? 1,
    payUrl: `${siteUrl()}/invoice/${invoice.pay_token as string}`,
    ...(lineItems.length
      ? {
          lineItems,
          subtotalCents: Number(invoice["subtotal_cents"] ?? 0),
          discountCents: Number(invoice["discount_cents"] ?? 0),
        }
      : {}),
  });

  try {
    await storeDocument({
      quoteId: invoice.quote_id as string,
      entity: "invoice",
      entityId: invoice.id as string,
      kind: "invoice",
      doc,
      slug: invoice.invoice_number as string,
    });
  } catch (error) {
    console.error("[invoice:render]", (error as Error).message);
  }
}

type InvoiceRow = Record<string, unknown>;

const OPEN_STATUSES = ["draft", "scheduled", "sent", "viewed", "partially_paid", "overdue"];

function balanceOf(invoice: InvoiceRow): number {
  return Math.max(0, Number(invoice["amount_cents"]) - Number(invoice["amount_paid_cents"] ?? 0));
}

/** Loads an invoice by its public pay token together with the client details. */
export async function loadInvoiceByToken(payToken: string) {
  const db = adminDb();
  const { data: invoice } = await db
    .from("invoices")
    .select(
      "id, quote_id, invoice_number, sequence, amount_cents, amount_paid_cents, currency, status, due_date, issue_date, description, sent_at, paid_at, viewed_at",
    )
    .eq("pay_token", payToken)
    .maybeSingle();
  if (!invoice) return null;

  const { data: quote } = await db
    .from("quotes")
    .select("quote_number, contact_name, contact_email, secondary_emails, company")
    .eq("id", invoice.quote_id)
    .maybeSingle();

  const { data: agreement } = await db
    .from("agreements")
    .select("id, agreement_number, total_cents")
    .eq("quote_id", invoice.quote_id)
    .eq("status", "signed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const project = await getProjectPaymentSummary(invoice.quote_id as string);

  return {
    invoice: invoice as InvoiceRow,
    quote: (quote ?? null) as InvoiceRow | null,
    agreement: (agreement ?? null) as InvoiceRow | null,
    project,
  };
}

/** Records the first view of an invoice (audit + status transition). */
export async function markInvoiceViewed(invoiceId: string, status: string, viewedAt: unknown) {
  if (viewedAt) return;
  const db = adminDb();
  const patch: Record<string, unknown> = { viewed_at: new Date().toISOString() };
  if (status === "sent") patch["status"] = "viewed";
  await db.from("invoices").update(patch).eq("id", invoiceId);
}

/**
 * Creates a payment for an invoice through the active payment provider. The
 * amount is always computed server-side from the stored invoice; the browser
 * cannot influence it. The client only chooses the method family (bank/ACH or
 * card), and the provider decides how that family is presented.
 */
export async function startInvoicePayment(
  payToken: string,
  method: "bank" | "card" = "bank",
  scope: "invoice" | "project" = "invoice",
) {
  const { PaymentService, getActiveProviderName, getActiveEnvironment } = await import(
    "@/lib/payments/service.server"
  );
  const { getPaymentMethodSettings } = await import("@/lib/settings.server");
  const enabled = await getPaymentMethodSettings();
  if (!enabled[method]) {
    throw new Error(
      method === "bank"
        ? "Bank (ACH) payments aren't available right now. Please pay by credit or debit card."
        : "Card payments aren't available right now. Please contact us to arrange payment.",
    );
  }
  const db = adminDb();
  const loaded = await loadInvoiceByToken(payToken);
  if (!loaded) throw new Error("Invoice not found");

  const { invoice, quote, project } = loaded;
  const status = String(invoice["status"]);
  if (!OPEN_STATUSES.includes(status)) {
    throw new Error("This invoice is not open for payment.");
  }
  const invoiceBalance = balanceOf(invoice);
  const amountCents = scope === "project" ? Math.max(invoiceBalance, project.balanceCents) : invoiceBalance;
  if (amountCents <= 0) throw new Error("This invoice is already paid in full.");

  const provider = await getActiveProviderName();
  const environment = await getActiveEnvironment();

  const { data: attempt, error: attemptError } = await db
    .from("invoice_payments")
    .insert({
      invoice_id: invoice["id"],
      amount_cents: amountCents,
      currency: String(invoice["currency"] ?? "usd"),
      status: "created",
      provider,
      environment,
      metadata: { method_choice: method, scope },
    })
    .select("id, payment_reference")
    .single();
  if (attemptError || !attempt) throw new Error("Could not start the payment. Please try again.");

  const snapshot = await PaymentService.createPayment({
    amountCents,
    currency: String(invoice["currency"] ?? "usd"),
    reference: attempt.payment_reference as string,
    description: `BLEXware ${String(invoice["invoice_number"])}`,
    customerEmail: (quote?.["contact_email"] as string | undefined) ?? null,
    customerName: (quote?.["contact_name"] as string | undefined) ?? null,
    returnUrl: `${siteUrl()}/invoice/${payToken}?ref=${attempt.payment_reference as string}`,
    methods: method,
    metadata: { invoice_payment_id: attempt.id as string, invoice_number: String(invoice["invoice_number"]) },
  });

  await db
    .from("invoice_payments")
    .update({
      provider_payment_id: snapshot.providerPaymentId,
      hyperswitch_payment_id: provider === "hyperswitch" ? snapshot.providerPaymentId : null,
      hyperswitch_connector: snapshot.connector,
      status: snapshot.status,
    })
    .eq("id", attempt.id);

  await writeAudit({
    actorLabel: "client",
    action: "payment.created",
    entity: "invoice",
    entityId: invoice["id"] as string,
    metadata: { amount_cents: amountCents, reference: attempt.payment_reference, method, provider, environment },
  });

  const config = await PaymentService.publicConfig();
  return {
    provider: config.provider,
    checkout: config.checkout,
    clientToken: snapshot.clientToken,
    amountCents,
    method,
    scope,
    reference: attempt.payment_reference as string,
  };
}

/**
 * Spreads money that exceeds the paid invoice across the remaining open
 * installments in sequence order. Scheduled installments are issued as paid
 * (no client email) so nothing is invoiced again later.
 */
async function settleRemainingInstallments(input: {
  quoteId: string;
  excludeInvoiceId: string;
  amountCents: number;
}) {
  const db = adminDb();
  const { data: rows } = await db
    .from("invoices")
    .select("id, amount_cents, amount_paid_cents, status")
    .eq("quote_id", input.quoteId)
    .neq("id", input.excludeInvoiceId)
    .not("status", "in", "(void,cancelled,paid)")
    .order("sequence");

  let remaining = input.amountCents;
  const now = new Date().toISOString();
  for (const row of rows ?? []) {
    if (remaining <= 0) break;
    const owed = Math.max(0, Number(row.amount_cents) - Number(row.amount_paid_cents ?? 0));
    if (owed <= 0) continue;
    const applied = Math.min(owed, remaining);
    remaining -= applied;
    const paid = Number(row.amount_paid_cents ?? 0) + applied;
    const settled = paid >= Number(row.amount_cents);
    await db
      .from("invoices")
      .update({
        amount_paid_cents: paid,
        status: settled ? "paid" : "partially_paid",
        ...(settled ? { paid_at: now } : {}),
        ...(String(row.status) === "scheduled"
          ? { sent_at: now, issue_date: now.slice(0, 10), scheduled_send_at: null }
          : {}),
      })
      .eq("id", row.id);
    await renderInvoiceDocument(row.id as string);
  }

  return { remainingCents: remaining };
}


/**
 * Applies an authoritative payment status to BLEXware records. Idempotent:
 * duplicate or out-of-order deliveries never double-credit an invoice.
 */
export async function applyPaymentStatus(input: {
  providerPaymentId: string;
  status: import("@/lib/payments/service.server").PaymentStatus;
  amountCents?: number;
  currency?: string;
  paymentMethod?: string | null;
  connector?: string | null;
  processorTransactionId?: string | null;
  failureCode?: string | null;
  failureMessage?: string | null;
}) {
  const { recordPackagePayment } = await import("@/lib/orders.server");
  const packageResult = await recordPackagePayment(input);
  if (packageResult) {
    if (packageResult.changed) {
      // Keep the normal receipt/document path, but never roll back payment for delivery errors.
      try {
        await renderInvoiceDocument(packageResult.invoiceId);
        const { data: invoice } = await adminDb().from("invoices").select("invoice_number").eq("id", packageResult.invoiceId).single();
        const { data: quote } = await adminDb().from("quotes").select("contact_name, contact_email, secondary_emails").eq("id", packageResult.quoteId).single();
        if (quote && invoice) {
          const project = await getProjectPaymentSummary(packageResult.quoteId);
          const { emailReceipt } = await import("@/lib/engagement-email.server");
          await emailReceipt({ to: String(quote.contact_email), cc: secondaryEmailCc(quote), name: String(quote.contact_name),
            invoiceNumber: String(invoice.invoice_number), amountCents: input.amountCents ?? 0,
            projectBalanceCents: project.balanceCents, remainingInvoices: project.remainingInvoices,
            nextScheduledSendAt: project.installments.find((row) => row.balanceCents > 0)?.scheduledSendAt ?? null });
        }
      } catch (error) { console.error("[orders] receipt delivery failed", error); }
    }
    return { applied: true as const, invoicePaymentId: packageResult.invoicePaymentId };
  }
  const db = adminDb();
  let matchedAttempt = await db
    .from("invoice_payments")
    .select("id, invoice_id, amount_cents, status, currency")
    .eq("provider_payment_id", input.providerPaymentId)
    .maybeSingle()
    .then((r) => r.data);
  if (!matchedAttempt) {
    // Backward compatibility: older rows may only have hyperswitch_payment_id.
    const { data: legacy } = await db
      .from("invoice_payments")
      .select("id, invoice_id, amount_cents, status, currency")
      .eq("hyperswitch_payment_id", input.providerPaymentId)
      .maybeSingle();
    if (!legacy) return { applied: false as const };
    await db.from("invoice_payments").update({ provider_payment_id: input.providerPaymentId }).eq("id", legacy.id);
    matchedAttempt = legacy;
  }

  const previous = String(matchedAttempt.status);
  const alreadySucceeded = previous === "succeeded";

  await db
    .from("invoice_payments")
    .update({
      status: input.status,
      payment_method: input.paymentMethod ?? null,
      hyperswitch_connector: input.connector ?? null,
      processor_transaction_id: input.processorTransactionId ?? null,
      failure_code: input.failureCode ?? null,
      failure_message: input.failureMessage ?? null,
      ...(input.status === "succeeded" && !alreadySucceeded ? { paid_at: new Date().toISOString() } : {}),
    })
    .eq("id", matchedAttempt.id);

  const { data: invoice } = await db
    .from("invoices")
    .select("id, quote_id, invoice_number, amount_cents, amount_paid_cents, status, sequence, pay_token")
    .eq("id", matchedAttempt.invoice_id)
    .maybeSingle();
  if (!invoice) return { applied: false as const };

  const { data: quote } = await db
    .from("quotes")
    .select("contact_name, contact_email, secondary_emails")
    .eq("id", invoice.quote_id)
    .maybeSingle();
  const url = `${siteUrl()}/invoice/${invoice.pay_token as string}`;
   const { emailPaymentUpdate, emailReceipt, notifyTeam } = await import("@/lib/engagement-email.server");

  if (input.status === "succeeded" && !alreadySucceeded) {
    const credited = Number(input.amountCents ?? matchedAttempt.amount_cents);
    const invoiceBalance = Math.max(
      0,
      Number(invoice.amount_cents) - Number(invoice.amount_paid_cents ?? 0),
    );
    const appliedHere = Math.min(credited, invoiceBalance);
    const paid = Number(invoice.amount_paid_cents ?? 0) + appliedHere;
    const balance = Math.max(0, Number(invoice.amount_cents) - paid);
    const nextStatus = balance === 0 ? "paid" : "partially_paid";

    await db
      .from("invoices")
      .update({
        amount_paid_cents: paid,
        status: nextStatus,
        ...(balance === 0 ? { paid_at: new Date().toISOString() } : {}),
      })
      .eq("id", invoice.id);

    if (balance === 0) {
      try {
        const { onSubscriptionInvoicePaid } = await import("@/lib/subscriptions.server");
        await onSubscriptionInvoicePaid(invoice.id as string);
      } catch (error) {
        console.error("[subscriptions] paid hook failed", error);
      }
    }

    // A full-balance payment covers later installments too — settle them in
    // sequence order instead of leaving them scheduled for a future email.
    const overflow = credited - appliedHere;
    if (overflow > 0) {
      await settleRemainingInstallments({
        quoteId: invoice.quote_id as string,
        excludeInvoiceId: invoice.id as string,
        amountCents: overflow,
      });
    }

    // Re-render the invoice document so downloads show the new paid/balance state.
    await renderInvoiceDocument(invoice.id as string);


    const project = await getProjectPaymentSummary(invoice.quote_id as string);
    const nextInstallment = project.installments.find((row) => row.balanceCents > 0);

    if (quote) {
      await emailReceipt({
        to: quote.contact_email as string,
        cc: secondaryEmailCc(quote),
        name: quote.contact_name as string,
        invoiceNumber: invoice.invoice_number as string,
        amountCents: credited,
        projectBalanceCents: project.balanceCents,
        remainingInvoices: project.remainingInvoices,
        nextScheduledSendAt: nextInstallment?.scheduledSendAt ?? null,
      });
      if (project.balanceCents === 0) {
        await emailPaymentUpdate({
          to: quote.contact_email as string,
          cc: secondaryEmailCc(quote),
          name: quote.contact_name as string,
          invoiceNumber: invoice.invoice_number as string,
          amountCents: credited,
          kind: "paid_in_full",
        });
      }
      await notifyTeam(`Payment received — ${invoice.invoice_number as string}`, [
        `${quote.contact_name as string} (${quote.contact_email as string}) paid ${invoice.invoice_number as string}.`,
        `Project balance: ${project.balanceCents === 0 ? "paid in full" : `$${(project.balanceCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`}.`,
        Number(invoice.sequence) === 1 && balance === 0 ? "This was the first invoice — work can begin." : "",
      ].filter(Boolean));
    }

    // The project is NOT marked complete here: payment in full and delivery
    // sign-off are separate. Completion is requested by an admin and confirmed
    // by the client (see requestProjectCompletion / respondToProjectCompletion).
  }

  if (input.status === "processing" && previous !== "processing" && quote) {
    await emailPaymentUpdate({
      to: quote.contact_email as string,
      cc: secondaryEmailCc(quote),
      name: quote.contact_name as string,
      invoiceNumber: invoice.invoice_number as string,
      amountCents: Number(matchedAttempt.amount_cents),
      kind: "processing",
      url,
    });
  }

  if (input.status === "failed" && previous !== "failed" && quote) {
    await emailPaymentUpdate({
      to: quote.contact_email as string,
      cc: secondaryEmailCc(quote),
      name: quote.contact_name as string,
      invoiceNumber: invoice.invoice_number as string,
      amountCents: Number(matchedAttempt.amount_cents),
      kind: "failed",
      url,
    });
  }

  await writeAudit({
    actorLabel: "payments",
    action: `payment.${input.status}`,
    entity: "invoice",
    entityId: invoice.id as string,
    metadata: {
      invoice: invoice.invoice_number,
      provider_payment_id: input.providerPaymentId,
      amount_cents: input.amountCents ?? matchedAttempt.amount_cents,
    },
  });

  return { applied: true as const, invoicePaymentId: matchedAttempt.id as string };
}

/** Pulls the authoritative status from the payment service and applies it. */
export async function syncPayment(providerPaymentId: string) {
  const { PaymentService } = await import("@/lib/payments/service.server");
  const snapshot = await PaymentService.getPayment(providerPaymentId);
  return applyPaymentStatus({
    providerPaymentId: snapshot.providerPaymentId,
    status: snapshot.status,
    amountCents: snapshot.amountCents,
    paymentMethod: snapshot.paymentMethod,
    connector: snapshot.connector,
    processorTransactionId: snapshot.processorTransactionId,
    failureCode: snapshot.failureCode,
    failureMessage: snapshot.failureMessage,
  });
}

/** Issues a full or partial refund against a recorded payment. */
export async function refundInvoicePayment(input: {
  invoicePaymentId: string;
  amountCents: number;
  reason?: string | null;
  actorId?: string | null;
}) {
  const { PaymentService } = await import("@/lib/payments/service.server");
  const db = adminDb();
  const { data: attempt } = await db
    .from("invoice_payments")
    .select("id, invoice_id, amount_cents, status, provider_payment_id, hyperswitch_payment_id")
    .eq("id", input.invoicePaymentId)
    .maybeSingle();
  const providerPaymentId = attempt?.provider_payment_id ?? attempt?.hyperswitch_payment_id;
  if (!attempt || attempt.status !== "succeeded" || !providerPaymentId) {
    throw new Error("Only settled payments can be refunded.");
  }
  if (input.amountCents <= 0 || input.amountCents > Number(attempt.amount_cents)) {
    throw new Error("Refund amount is outside the payment amount.");
  }

  const refund = await PaymentService.refundPayment({
    providerPaymentId: providerPaymentId as string,
    amountCents: input.amountCents,
    reason: input.reason ?? null,
  });

  await db.from("refunds").insert({
    invoice_payment_id: attempt.id,
    amount_cents: input.amountCents,
    reason: input.reason ?? null,
    initiated_by: input.actorId ?? null,
    initiated_label: "admin",
    provider_refund_id: refund.refundId,
    hyperswitch_refund_id: refund.refundId,
    status: refund.status,
  });

  await writeAudit({
    actorId: input.actorId ?? null,
    actorLabel: "admin",
    action: "payment.refund_requested",
    entity: "invoice",
    entityId: attempt.invoice_id as string,
    metadata: { amount_cents: input.amountCents, refund_id: refund.refundId, status: refund.status },
  });

  return { status: refund.status, refundId: refund.refundId };
}

/** Applies a confirmed refund status coming from a webhook. */
export async function applyRefundStatus(input: {
  refundId: string;
  status: string;
  amountCents: number;
  processorRefundId?: string | null;
}) {
  const { data: packageRefund, error: packageRefundError } = await adminDb().rpc("record_package_refund", {
    p_refund_id: input.refundId, p_status: input.status, p_amount: input.amountCents, p_transaction_id: input.processorRefundId ?? null,
  });
  if (packageRefundError) throw new Error(packageRefundError.message);
  if (packageRefund?.handled) {
    if (packageRefund.changed) {
      try {
        const { data: quote } = await adminDb().from("quotes").select("contact_name,contact_email,secondary_emails").eq("id", packageRefund.quoteId).single();
        const { data: refund } = await adminDb().from("refunds").select("invoice_payment_id").eq("provider_refund_id", input.refundId).single();
        const { data: payment } = await adminDb().from("invoice_payments").select("invoice_id").eq("id", refund?.invoice_payment_id).single();
        const { data: invoice } = await adminDb().from("invoices").select("invoice_number").eq("id", payment?.invoice_id).single();
        if (quote && invoice) {
          const { emailPaymentUpdate } = await import("@/lib/engagement-email.server");
          await emailPaymentUpdate({ to: String(quote.contact_email), cc: secondaryEmailCc(quote), name: String(quote.contact_name), invoiceNumber: String(invoice.invoice_number), amountCents: input.amountCents, kind: "refunded" });
        }
      } catch (error) { console.error("[orders] refund notification failed", error); }
    }
    return;
  }
  const db = adminDb();
  const { data: refund } = await db
    .from("refunds")
    .select("id, invoice_payment_id, status, provider_refund_id, hyperswitch_refund_id")
    .or(`provider_refund_id.eq.${input.refundId},hyperswitch_refund_id.eq.${input.refundId}`)
    .maybeSingle();
  if (!refund) return;
  if (refund.status === input.status) return;

  await db
    .from("refunds")
    .update({ status: input.status, processor_refund_id: input.processorRefundId ?? null })
    .eq("id", refund.id);

  if (input.status !== "succeeded") return;

  const { data: attempt } = await db
    .from("invoice_payments")
    .select("id, invoice_id, amount_cents")
    .eq("id", refund.invoice_payment_id)
    .maybeSingle();
  if (!attempt) return;

  const refunded = input.amountCents >= Number(attempt.amount_cents) ? "refunded" : "partially_refunded";
  await db.from("invoice_payments").update({ status: refunded }).eq("id", attempt.id);

  const { data: invoice } = await db
    .from("invoices")
    .select("id, quote_id, invoice_number, amount_cents, amount_paid_cents")
    .eq("id", attempt.invoice_id)
    .maybeSingle();
  if (!invoice) return;

  const paid = Math.max(0, Number(invoice.amount_paid_cents ?? 0) - input.amountCents);
  await db
    .from("invoices")
    .update({ amount_paid_cents: paid, status: paid > 0 ? "partially_paid" : "sent", paid_at: null })
    .eq("id", invoice.id);

  const { data: quote } = await db
    .from("quotes")
    .select("contact_name, contact_email, secondary_emails")
    .eq("id", invoice.quote_id)
    .maybeSingle();
  if (quote) {
     const { emailPaymentUpdate } = await import("@/lib/engagement-email.server");
    await emailPaymentUpdate({
      to: quote.contact_email as string,
      cc: secondaryEmailCc(quote),
      name: quote.contact_name as string,
      invoiceNumber: invoice.invoice_number as string,
      amountCents: input.amountCents,
      kind: "refunded",
    });
  }

  await writeAudit({
    actorLabel: "payments",
    action: "payment.refunded",
    entity: "invoice",
    entityId: invoice.id as string,
    metadata: { amount_cents: input.amountCents, refund_id: input.refundId },
  });
}

/** Records a payment BLEXware received outside the platform (check, transfer). */
export async function recordOfflinePayment(input: {
  invoiceId: string;
  amountCents: number;
  note?: string | null;
  actorId?: string | null;
}) {
  const db = adminDb();
  const { data: attempt, error } = await db
    .from("invoice_payments")
    .insert({
      invoice_id: input.invoiceId,
      amount_cents: input.amountCents,
      status: "created",
      payment_method: "offline",
      metadata: { note: input.note ?? null },
    })
    .select("id, payment_reference")
    .single();
  if (error || !attempt) throw new Error("Could not record the payment.");

  const providerPaymentId = `offline_${attempt.payment_reference as string}`;
  await db
    .from("invoice_payments")
    .update({ provider_payment_id: providerPaymentId, hyperswitch_payment_id: providerPaymentId })
    .eq("id", attempt.id);

  await applyPaymentStatus({
    providerPaymentId,
    status: "succeeded",
    amountCents: input.amountCents,
    paymentMethod: "offline",
  });

  await writeAudit({
    actorId: input.actorId ?? null,
    actorLabel: "admin",
    action: "payment.offline_recorded",
    entity: "invoice",
    entityId: input.invoiceId,
    metadata: { amount_cents: input.amountCents, note: input.note ?? null },
  });

  return { ok: true };
}

/** Cron worker: send due invoices and close expired proposals/estimates. */
export async function runScheduledWork() {
  const db = adminDb();
  const now = new Date().toISOString();

  const { data: due } = await db
    .from("invoices")
    .select("id")
    .eq("status", "scheduled")
    .eq("paused", false)
    .lte("scheduled_send_at", now);
  let invoicesSent = 0;
  let invoicesFailed = 0;
  // When the provider says the account is out of credits, every further send in
  // this run will fail the same way — stop and record the reason instead.
  let creditsExhausted: string | null = null;
  const dueList = (due ?? []) as { id: unknown }[];
  for (let index = 0; index < dueList.length; index += 1) {
    const invoice = dueList[index]!;
    if (creditsExhausted) {
      invoicesFailed += 1;
      await patchInvoiceDelivery(invoice.id as string, {
        delivery_error: creditsExhausted,
        delivery_attempted_at: now,
      });
      continue;
    }
    try {
      const result = await dispatchInvoice(invoice.id as string);
      if (result.emailed) invoicesSent += 1;
      else {
        invoicesFailed += 1;
        if (isOutOfCredits(result.reason)) creditsExhausted = result.reason ?? null;
      }
    } catch (error) {
      invoicesFailed += 1;
      console.error("[cron:invoice]", error);
    }
  }

  const { data: staleProposals } = await db
    .from("proposals")
    .select("id, quote_id")
    .eq("status", "sent")
    .lt("expires_at", now);
  for (const proposal of staleProposals ?? []) {
    await db
      .from("proposals")
      .update({ status: "declined", responded_at: now, client_response_note: "Automatically closed after 5 days." })
      .eq("id", proposal.id);
    await db.from("quotes").update({ status: "declined" }).eq("id", proposal.quote_id);
    await writeAudit({
      actorLabel: "system",
      action: "proposal.auto_declined",
      entity: "quote",
      entityId: proposal.quote_id as string,
    });
  }

  const { data: staleEstimates } = await db
    .from("estimates")
    .select("id, quote_id")
    .eq("status", "sent")
    .lt("expires_at", now);
  for (const estimate of staleEstimates ?? []) {
    await db.from("estimates").update({ status: "expired", responded_at: now }).eq("id", estimate.id);
    await writeAudit({
      actorLabel: "system",
      action: "estimate.expired",
      entity: "quote",
      entityId: estimate.quote_id as string,
    });
  }

  // Overdue sweep: unpaid invoices past their due date.
  const today = new Date().toISOString().slice(0, 10);
  const { data: overdue } = await db
    .from("invoices")
    .select("id")
    .in("status", ["sent", "viewed", "partially_paid"])
    .lt("due_date", today);
  for (const invoice of overdue ?? []) {
    await db.from("invoices").update({ status: "overdue" }).eq("id", invoice.id);
  }

  // Payment reminders recur every three weekdays. The persisted timestamp
  // makes retries idempotent even when the scheduler runs more than once.
  let remindersSent = 0;
  let remindersFailed = 0;
  let smsRemindersSent = 0;
  const { data: reminderRows, error: reminderReadError } = await db
    .from("invoices")
    .select(
      "id, quote_id, invoice_number, amount_cents, amount_paid_cents, due_date, pay_token, last_reminder_at, reminder_count, sms_reminder_count, last_sms_reminder_at, subscription_id",
    )
    .in("status", ["sent", "viewed", "partially_paid", "overdue"])
    .lt("due_date", today)
    .limit(100);
  if (reminderReadError) {
    // Migration 017 may still be waiting to be applied; invoicing continues.
    console.error("[cron:invoice-reminders]", reminderReadError.message);
  } else {
    for (const invoice of reminderRows ?? []) {
      const anchor = (invoice.last_reminder_at as string | null) ?? `${invoice.due_date as string}T12:00:00Z`;
      const balance = Math.max(0, Number(invoice.amount_cents) - Number(invoice.amount_paid_cents ?? 0));
      if (!balance || !isBusinessDayDue(anchor, 3, new Date(now))) continue;
      const { data: quote } = await db
        .from("quotes")
        .select("contact_name, contact_email, secondary_emails, phone, sms_opt_in")
        .eq("id", invoice.quote_id)
        .maybeSingle();
      if (!quote?.contact_email) continue;
      try {
        const subscription = await subscriptionBillContext(invoice.id as string, (invoice.subscription_id as string | null) ?? null);
        const payUrl = `${siteUrl()}/invoice/${invoice.pay_token as string}`;
        const result = await emailInvoiceReminder({
          to: quote.contact_email as string,
          cc: secondaryEmailCc(quote),
          name: quote.contact_name as string,
          invoiceNumber: invoice.invoice_number as string,
          balanceCents: balance,
          dueDate: invoice.due_date as string,
          url: payUrl,
          serviceName: subscription?.serviceName ?? null,
        });
        if (!result.sent) {
          remindersFailed += 1;
          continue;
        }
        remindersSent += 1;
        await db
          .from("invoices")
          .update({
            last_reminder_at: now,
            reminder_count: Number(invoice.reminder_count ?? 0) + 1,
          } as never)
          .eq("id", invoice.id);
        await writeAudit({
          actorLabel: "system",
          action: "invoice.reminder_sent",
          entity: "invoice",
          entityId: invoice.id as string,
          metadata: { channel: "email", reminder_number: Number(invoice.reminder_count ?? 0) + 1 },
        });

        // Text reminder alongside the email, only for clients who opted in.
        if (quote.sms_opt_in && quote.phone) {
          const { sendSms } = await import("@/lib/sms.server");
          const smsResult = await sendSms({
            to: quote.phone as string,
            message: subscription
              ? subscriptionReminderSms({
                  invoiceNumber: invoice.invoice_number as string,
                  balanceCents: balance,
                  serviceName: subscription.serviceName,
                  url: payUrl,
                })
              : `BLEXware: invoice ${invoice.invoice_number as string} has ${formatMoney(balance)} outstanding. Pay: ${payUrl} Reply STOP to opt out.`,
          });
          if (smsResult.sent) {
            smsRemindersSent += 1;
            await db
              .from("invoices")
              .update({
                last_sms_reminder_at: now,
                sms_reminder_count: Number(invoice.sms_reminder_count ?? 0) + 1,
              } as never)
              .eq("id", invoice.id);
            await writeAudit({
              actorLabel: "system",
              action: "invoice.reminder_sent",
              entity: "invoice",
              entityId: invoice.id as string,
              metadata: {
                channel: "sms",
                reminder_number: Number(invoice.sms_reminder_count ?? 0) + 1,
              },
            });
          } else {
            console.error("[cron:invoice-reminder-sms]", invoice.id, smsResult.reason);
          }
        }
      } catch (error) {
        remindersFailed += 1;
        console.error("[cron:invoice-reminder]", error);
      }
    }
  }

  // Reconciliation: re-check payments still reported as processing.
  const { data: pending } = await db
    .from("invoice_payments")
    .select("provider_payment_id, hyperswitch_payment_id")
    .in("status", ["processing", "action_required"])
    .or("provider_payment_id.not.is.null,hyperswitch_payment_id.not.is.null")
    .limit(50);
  for (const payment of pending ?? []) {
    const providerPaymentId = payment.provider_payment_id ?? payment.hyperswitch_payment_id;
    if (!providerPaymentId) continue;
    try {
      await syncPayment(providerPaymentId as string);
    } catch (error) {
      console.error("[cron:reconcile]", error);
    }
  }

  let renewalsIssued = 0;
  try {
    const { runSubscriptionRenewals } = await import("@/lib/subscriptions.server");
    renewalsIssued = (await runSubscriptionRenewals()).renewalsIssued;
  } catch (error) {
    console.error("[cron:subscriptions]", error);
  }

  const summary = {
    subscriptionRenewalsIssued: renewalsIssued,
    invoicesSent,
    invoicesFailed,
    proposalsClosed: staleProposals?.length ?? 0,
    estimatesExpired: staleEstimates?.length ?? 0,
    invoicesOverdue: overdue?.length ?? 0,
    remindersSent,
    remindersFailed,
    smsRemindersSent,
    paymentsReconciled: pending?.length ?? 0,
    deliveryError: creditsExhausted,
  };

  // Heartbeat so the team can see on the dashboard that the nightly job ran.
  try {
    await db
      .from("app_settings")
      .upsert(
        { key: "cron_heartbeat", value: { ranAt: now, ...summary }, updated_at: now } as never,
        { onConflict: "key" },
      );
  } catch (error) {
    console.error("[cron:heartbeat]", error);
  }

  return summary;
}
