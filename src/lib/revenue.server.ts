import type { SupabaseClient } from "@supabase/supabase-js";
import { campaignProgress, collectionTrend, computeRevenueMetrics, type RevenueGoal, type InvoiceRow, type PaymentRow, type RefundRow } from "@/lib/revenue";

export interface RevenueDashboard {
  metrics: ReturnType<typeof computeRevenueMetrics> & { activeOrders: number; activeProjects: number };
  trend: { month: string; netCents: number }[];
  recentTransactions: { id: string; kind: "payment" | "refund"; amountCents: number; status: string; at: string; invoiceNumber: string; client: string; quoteId: string }[];
  outstanding: { id: string; invoiceNumber: string; client: string; quoteId: string; dueCents: number; status: string; dueDate: string | null }[];
  stageCounts: Record<string, { count: number; valueCents: number }>;
  campaign: ReturnType<typeof campaignProgress> | null;
  orders: { id: string; orderNumber: string; quoteId: string; status: string; paymentStatus: string; totalCents: number; paidCents: number; createdAt: string; name: string }[];
}

/** Loads dashboard data. Test records are excluded unless includeTest is set (integration tests only). */
export async function loadRevenueDashboard(db: SupabaseClient, opts: { includeTest?: boolean; now?: Date } = {}): Promise<RevenueDashboard> {
  let qq = db.from("quotes").select("id,status,contact_name,company,is_test").is("deleted_at", null);
  if (!opts.includeTest) qq = qq.eq("is_test", false);
  const { data: quotes, error: qe } = await qq.limit(5000);
  if (qe) throw new Error(qe.message);
  const quoteMap = new Map((quotes ?? []).map((q) => [String(q.id), q]));
  const ids = [...quoteMap.keys()];
  const inIds = ids.length ? ids : ["00000000-0000-0000-0000-000000000000"];

  const [{ data: invoices, error: ie }, { data: orders, error: oe }, { data: prospects, error: pe }] = await Promise.all([
    db.from("invoices").select("id,quote_id,invoice_number,amount_cents,amount_paid_cents,status,due_date").in("quote_id", inIds).limit(10000),
    db.from("orders").select("id,order_number,quote_id,status,payment_status,total_cents,amount_paid_cents,created_at,package_snapshot").in("quote_id", inIds).order("created_at", { ascending: false }).limit(2000),
    db.from("prospects").select("stage,estimated_value_cents,probability").limit(5000),
  ]);
  if (ie || oe || pe) throw new Error((ie ?? oe ?? pe)!.message);
  const invMap = new Map((invoices ?? []).map((i) => [String(i.id), i]));
  const invIds = [...invMap.keys()];
  const { data: payments, error: pye } = invIds.length
    ? await db.from("invoice_payments").select("id,invoice_id,amount_cents,status,paid_at,created_at").in("invoice_id", invIds).limit(10000)
    : { data: [], error: null };
  if (pye) throw new Error(pye.message);
  const payMap = new Map((payments ?? []).map((p) => [String(p.id), p]));
  const payIds = [...payMap.keys()];
  const { data: refunds, error: re } = payIds.length
    ? await db.from("refunds").select("id,invoice_payment_id,amount_cents,status,created_at").in("invoice_payment_id", payIds).limit(10000)
    : { data: [], error: null };
  if (re) throw new Error(re.message);

  const prospectRows = (prospects ?? []).map((p) => ({ stage: String(p.stage), estimated_value_cents: Number(p.estimated_value_cents), probability: Number(p.probability) }));
  const wonDeals = [
    ...prospectRows.filter((p) => p.stage === "won").map((p) => p.estimated_value_cents),
    ...(orders ?? []).filter((o) => o.status === "active").map((o) => Number(o.total_cents)),
  ];
  const base = computeRevenueMetrics({
    payments: (payments ?? []) as PaymentRow[], refunds: (refunds ?? []) as RefundRow[],
    invoices: (invoices ?? []) as InvoiceRow[], prospects: prospectRows, wonDealValuesCents: wonDeals,
  });
  const clientOf = (quoteId: string) => { const q = quoteMap.get(quoteId); return q ? String(q.company || q.contact_name) : "Client"; };
  const stageCounts: RevenueDashboard["stageCounts"] = {};
  for (const p of prospectRows) {
    const s = (stageCounts[p.stage] ??= { count: 0, valueCents: 0 });
    s.count += 1; s.valueCents += p.estimated_value_cents;
  }
  const tx: RevenueDashboard["recentTransactions"] = [];
  for (const p of payments ?? []) {
    if (!["succeeded", "refunded", "partially_refunded", "disputed"].includes(String(p.status))) continue;
    const inv = invMap.get(String(p.invoice_id));
    if (!inv) continue;
    tx.push({ id: String(p.id), kind: "payment", amountCents: Number(p.amount_cents), status: String(p.status), at: String(p.paid_at ?? p.created_at), invoiceNumber: String(inv.invoice_number), client: clientOf(String(inv.quote_id)), quoteId: String(inv.quote_id) });
  }
  for (const r of refunds ?? []) {
    if (r.status !== "succeeded") continue;
    const inv = invMap.get(String(payMap.get(String(r.invoice_payment_id))?.invoice_id));
    if (!inv) continue;
    tx.push({ id: String(r.id), kind: "refund", amountCents: Number(r.amount_cents), status: "refunded", at: String(r.created_at), invoiceNumber: String(inv.invoice_number), client: clientOf(String(inv.quote_id)), quoteId: String(inv.quote_id) });
  }
  tx.sort((a, b) => b.at.localeCompare(a.at));
  const outstanding = (invoices ?? [])
    .filter((i) => ["sent", "viewed", "partially_paid", "overdue", "scheduled"].includes(String(i.status)))
    .map((i) => ({ id: String(i.id), invoiceNumber: String(i.invoice_number), client: clientOf(String(i.quote_id)), quoteId: String(i.quote_id), dueCents: Math.max(0, Number(i.amount_cents) - Number(i.amount_paid_cents)), status: String(i.status), dueDate: (i.due_date as string | null) ?? null }))
    .filter((i) => i.dueCents > 0)
    .sort((a, b) => b.dueCents - a.dueCents);
  const { data: goalRow } = await db.from("app_settings").select("value").eq("key", "revenue_goal").maybeSingle();
  const goal = goalRow?.value as RevenueGoal | undefined;
  const campaign = goal && goal.target_cents > 0
    ? campaignProgress((payments ?? []) as PaymentRow[], (refunds ?? []) as RefundRow[], goal, opts.now ?? new Date())
    : null;
  return {
    campaign,
    metrics: {
      ...base,
      activeOrders: (orders ?? []).filter((o) => o.status === "active").length,
      activeProjects: (quotes ?? []).filter((q) => q.status === "invoicing").length,
    },
    trend: collectionTrend((payments ?? []) as PaymentRow[], (refunds ?? []) as RefundRow[], opts.now ?? new Date()),
    recentTransactions: tx.slice(0, 10),
    outstanding: outstanding.slice(0, 10),
    stageCounts,
    orders: (orders ?? []).slice(0, 8).map((o) => ({ id: String(o.id), orderNumber: String(o.order_number), quoteId: String(o.quote_id), status: String(o.status), paymentStatus: String(o.payment_status), totalCents: Number(o.total_cents), paidCents: Number(o.amount_paid_cents), createdAt: String(o.created_at), name: String((o.package_snapshot as { name?: string } | null)?.name ?? "Package") })),
  };
}
