import { expect, test } from "@playwright/test";
import { collectionTrend, computeRevenueMetrics, prospectInputSchema } from "../../src/lib/revenue";

const now = "2026-12-01T00:00:00Z";
const base = { payments: [], refunds: [], invoices: [], prospects: [], wonDealValuesCents: [] };

test("gross captured counts only succeeded captures, not pending or failed payments", () => {
  const m = computeRevenueMetrics({ ...base, payments: [
    { amount_cents: 75_000, status: "succeeded", paid_at: now, created_at: now },
    { amount_cents: 50_000, status: "pending", paid_at: null, created_at: now },
    { amount_cents: 20_000, status: "failed", paid_at: null, created_at: now },
  ] });
  expect(m.grossCapturedCents).toBe(75_000);
});
test("net collections = gross captured minus completed refunds and reversals", () => {
  const m = computeRevenueMetrics({ ...base,
    payments: [
      { amount_cents: 100_000, status: "partially_refunded", paid_at: now, created_at: now },
      { amount_cents: 30_000, status: "disputed", paid_at: now, created_at: now },
    ],
    refunds: [{ amount_cents: 25_000, status: "succeeded", created_at: now }, { amount_cents: 9_000, status: "pending", created_at: now }],
  });
  expect(m.grossCapturedCents).toBe(130_000);
  expect(m.refundsCents).toBe(55_000);
  expect(m.netCollectionsCents).toBe(75_000);
});
test("receivables are unpaid amounts on issued invoices; drafts, voids and paid are excluded", () => {
  const m = computeRevenueMetrics({ ...base, invoices: [
    { amount_cents: 100_000, amount_paid_cents: 40_000, status: "partially_paid" },
    { amount_cents: 50_000, amount_paid_cents: 0, status: "overdue" },
    { amount_cents: 75_000, amount_paid_cents: 0, status: "draft" },
    { amount_cents: 10_000, amount_paid_cents: 0, status: "void" },
    { amount_cents: 20_000, amount_paid_cents: 20_000, status: "paid" },
  ] });
  expect(m.receivablesCents).toBe(110_000);
  expect(m.netCollectionsCents).toBe(0);
});
test("pipeline counts open prospects; weighted pipeline applies win probability", () => {
  const m = computeRevenueMetrics({ ...base, prospects: [
    { stage: "qualified", estimated_value_cents: 1_000_000, probability: 50 },
    { stage: "new", estimated_value_cents: 200_000, probability: 10 },
    { stage: "won", estimated_value_cents: 999_999, probability: 100 },
    { stage: "lost", estimated_value_cents: 500_000, probability: 0 },
  ] });
  expect(m.pipelineCents).toBe(1_200_000);
  expect(m.weightedPipelineCents).toBe(520_000);
  expect(m.netCollectionsCents).toBe(0);
});
test("conversion rate = won / (won + lost); none when nothing is closed", () => {
  const p = (stage: string) => ({ stage, estimated_value_cents: 0, probability: 0 });
  expect(computeRevenueMetrics({ ...base, prospects: [p("won"), p("lost"), p("lost"), p("lost"), p("new")] }).conversionRate).toBe(0.25);
  expect(computeRevenueMetrics({ ...base, prospects: [p("new")] }).conversionRate).toBeNull();
});
test("average deal size averages won deals", () => {
  expect(computeRevenueMetrics({ ...base, wonDealValuesCents: [100_000, 200_000] }).averageDealCents).toBe(150_000);
  expect(computeRevenueMetrics(base).averageDealCents).toBeNull();
});
test("collection trend groups net collections by month", () => {
  const t = collectionTrend(
    [{ amount_cents: 75_000, status: "succeeded", paid_at: "2026-11-10T00:00:00Z", created_at: now }],
    [{ amount_cents: 5_000, status: "succeeded", created_at: "2026-11-20T00:00:00Z" }],
    new Date("2026-12-11T00:00:00Z"), 3);
  expect(t).toEqual([{ month: "2026-10", netCents: 0 }, { month: "2026-11", netCents: 70_000 }, { month: "2026-12", netCents: 0 }]);
});
test("prospect input requires a name and a valid email when given", () => {
  expect(prospectInputSchema.safeParse({ name: "", estimatedValueCents: 0, probability: 10 }).success).toBe(false);
  expect(prospectInputSchema.safeParse({ name: "Ada", email: "nope", estimatedValueCents: 0, probability: 10 }).success).toBe(false);
  expect(prospectInputSchema.parse({ name: "Ada", email: " ADA@X.COM ", estimatedValueCents: 0, probability: 10 }).email).toBe("ada@x.com");
});

test("campaign progress: $20,000 goal over Dec 11–20 counts only net collections in the window", async () => {
  const { campaignProgress } = await import("../../src/lib/revenue");
  const goal = { name: "10-day push", target_cents: 2_000_000, start_date: "2026-12-11", end_date: "2026-12-20" };
  const p = campaignProgress(
    [
      { amount_cents: 600_000, status: "succeeded", paid_at: "2026-12-12T10:00:00Z", created_at: "" },
      { amount_cents: 400_000, status: "succeeded", paid_at: "2026-12-10T10:00:00Z", created_at: "" },
      { amount_cents: 300_000, status: "pending", paid_at: null, created_at: "2026-12-12T10:00:00Z" },
    ],
    [{ amount_cents: 100_000, status: "succeeded", created_at: "2026-12-13T00:00:00Z" }],
    goal, new Date("2026-12-15T12:00:00Z"));
  expect(p.collectedCents).toBe(500_000);
  expect(p.remainingCents).toBe(1_500_000);
  expect(p.percent).toBe(25);
  expect(p.daysLeft).toBe(6);
});
