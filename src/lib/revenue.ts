import { z } from "zod";

/** Pipeline stages, in board order. Won/lost are closed stages. */
export const PIPELINE_STAGES = [
  { id: "new", label: "New prospects" },
  { id: "contacted", label: "Contacted" },
  { id: "qualified", label: "Qualified" },
  { id: "proposal_sent", label: "Proposal sent" },
  { id: "negotiation", label: "Negotiation" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number]["id"];
const stageIds = PIPELINE_STAGES.map((s) => s.id) as [PipelineStage, ...PipelineStage[]];
export const stageSchema = z.enum(stageIds);
export const OPEN_STAGES: readonly PipelineStage[] = ["new", "contacted", "qualified", "proposal_sent", "negotiation"];
export const INTERACTION_KINDS = ["call", "email", "meeting", "note"] as const;

const optionalText = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
export const prospectInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  businessName: optionalText(200),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(254).optional().or(z.literal("")).transform((v) => (v ? v : null)),
  phone: optionalText(40),
  website: optionalText(300),
  estimatedValueCents: z.number().int().min(0).max(100_000_000_00),
  probability: z.number().int().min(0).max(100),
  notes: optionalText(4000),
});
export const interactionInputSchema = z.object({
  prospectId: z.string().uuid(),
  kind: z.enum(INTERACTION_KINDS),
  summary: z.string().trim().min(1, "Add a short summary").max(4000),
});

export interface PaymentRow { amount_cents: number; status: string; paid_at: string | null; created_at: string }
export interface RefundRow { amount_cents: number; status: string; created_at: string }
export interface InvoiceRow { amount_cents: number; amount_paid_cents: number; status: string }
export interface ProspectRow { stage: string; estimated_value_cents: number; probability: number }

/** Captured money: succeeded payments, including ones later refunded or reversed. */
const CAPTURED = new Set(["succeeded", "refunded", "partially_refunded", "disputed"]);
/** Invoices that are owed now. Drafts (future balances), voids, cancels and paid are not receivable. */
const RECEIVABLE = new Set(["sent", "viewed", "partially_paid", "overdue", "scheduled"]);

export interface RevenueMetrics {
  grossCapturedCents: number;
  refundsCents: number;
  netCollectionsCents: number;
  receivablesCents: number;
  pipelineCents: number;
  weightedPipelineCents: number;
  averageDealCents: number | null;
  conversionRate: number | null;
}

export function computeRevenueMetrics(input: {
  payments: PaymentRow[];
  refunds: RefundRow[];
  invoices: InvoiceRow[];
  prospects: ProspectRow[];
  wonDealValuesCents: number[];
}): RevenueMetrics {
  const n = (v: unknown) => Number(v ?? 0);
  const captured = input.payments.filter((p) => CAPTURED.has(p.status));
  const grossCapturedCents = captured.reduce((s, p) => s + n(p.amount_cents), 0);
  const reversals = captured.filter((p) => p.status === "disputed").reduce((s, p) => s + n(p.amount_cents), 0);
  const completedRefunds = input.refunds.filter((r) => r.status === "succeeded").reduce((s, r) => s + n(r.amount_cents), 0);
  const refundsCents = completedRefunds + reversals;
  const receivablesCents = input.invoices
    .filter((i) => RECEIVABLE.has(i.status))
    .reduce((s, i) => s + Math.max(0, n(i.amount_cents) - n(i.amount_paid_cents)), 0);
  const open = input.prospects.filter((p) => (OPEN_STAGES as readonly string[]).includes(p.stage));
  const pipelineCents = open.reduce((s, p) => s + n(p.estimated_value_cents), 0);
  const weightedPipelineCents = Math.round(open.reduce((s, p) => s + (n(p.estimated_value_cents) * n(p.probability)) / 100, 0));
  const won = input.prospects.filter((p) => p.stage === "won").length;
  const lost = input.prospects.filter((p) => p.stage === "lost").length;
  const deals = input.wonDealValuesCents;
  return {
    grossCapturedCents,
    refundsCents,
    netCollectionsCents: grossCapturedCents - refundsCents,
    receivablesCents,
    pipelineCents,
    weightedPipelineCents,
    averageDealCents: deals.length ? Math.round(deals.reduce((s, v) => s + v, 0) / deals.length) : null,
    conversionRate: won + lost > 0 ? won / (won + lost) : null,
  };
}

/** Net collections per calendar month (UTC), oldest first, for the last `months` months. */
export function collectionTrend(payments: PaymentRow[], refunds: RefundRow[], now: Date, months = 6) {
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    keys.push(d.toISOString().slice(0, 7));
  }
  const totals = new Map(keys.map((k) => [k, 0]));
  const add = (iso: string | null, cents: number) => {
    const k = iso?.slice(0, 7);
    if (k && totals.has(k)) totals.set(k, (totals.get(k) ?? 0) + cents);
  };
  for (const p of payments) if (CAPTURED.has(p.status)) add(p.paid_at ?? p.created_at, Number(p.amount_cents));
  for (const r of refunds) if (r.status === "succeeded") add(r.created_at, -Number(r.amount_cents));
  return keys.map((month) => ({ month, netCents: totals.get(month) ?? 0 }));
}

export interface RevenueGoal { name: string; target_cents: number; start_date: string; end_date: string }

/** Net collections inside the goal window (inclusive UTC dates) versus the target. */
export function campaignProgress(payments: PaymentRow[], refunds: RefundRow[], goal: RevenueGoal, now: Date) {
  const inWindow = (iso: string | null) => { const d = iso?.slice(0, 10); return !!d && d >= goal.start_date && d <= goal.end_date; };
  const collected =
    payments.filter((p) => CAPTURED.has(p.status) && inWindow(p.paid_at ?? p.created_at)).reduce((s, p) => s + Number(p.amount_cents), 0) -
    payments.filter((p) => p.status === "disputed" && inWindow(p.paid_at ?? p.created_at)).reduce((s, p) => s + Number(p.amount_cents), 0) -
    refunds.filter((r) => r.status === "succeeded" && inWindow(r.created_at)).reduce((s, r) => s + Number(r.amount_cents), 0);
  const end = Date.parse(`${goal.end_date}T23:59:59Z`);
  const daysLeft = Math.max(0, Math.ceil((end - now.getTime()) / 86_400_000));
  return {
    ...goal,
    collectedCents: collected,
    remainingCents: Math.max(0, goal.target_cents - collected),
    percent: goal.target_cents > 0 ? Math.min(100, Math.round((Math.max(0, collected) / goal.target_cents) * 100)) : 0,
    daysLeft,
  };
}
