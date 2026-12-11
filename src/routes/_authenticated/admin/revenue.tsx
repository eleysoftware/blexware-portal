import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FilePlus2, ListChecks, MessageSquarePlus, ShoppingBag, UserPlus, Wallet } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { Section } from "@/components/Section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/documents/types";
import { PIPELINE_STAGES } from "@/lib/revenue";
import { getRevenueDashboard } from "@/lib/revenue.functions";

export const Route = createFileRoute("/_authenticated/admin/revenue")({
  head: () => ({ meta: [{ title: "Revenue Command Center — BLEXware team" }, { name: "description", content: "Collections, receivables, pipeline and orders at a glance." }, { name: "robots", content: "noindex" }, { property: "og:title", content: "Revenue Command Center — BLEXware" }, { property: "og:description", content: "Team revenue dashboard." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: RevenuePage,
});

const money = (c: number | null) => (c === null ? "—" : formatMoney(c));
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });

function Metric({ label, value, hint, testId }: { label: string; value: string; hint?: string; testId: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5" data-testid={testId}>
      <p className="text-sm text-slate">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold text-foreground">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate">{hint}</p>}
    </div>
  );
}

function RevenuePage() {
  const fetchDashboard = useServerFn(getRevenueDashboard);
  const q = useQuery({ queryKey: ["revenue-dashboard"], queryFn: () => fetchDashboard() });
  const d = q.data;
  const max = Math.max(1, ...(d?.trend ?? []).map((t) => Math.abs(t.netCents)));
  const exceptions = d?.orders.filter((o) => o.status === "activation_failed") ?? [];
  return (
    <>
      <PageHero eyebrow="Team portal" title="Revenue Command Center" description="Cash collected, money still owed, and the deals you're working on — kept separate so pipeline is never counted as revenue." />
      <Section>
        {q.isPending && <p className="text-slate">Loading the dashboard…</p>}
        {q.isError && <p role="alert" className="text-destructive">{q.error.message}</p>}
        {d && (
          <div className="space-y-12">
            <section aria-labelledby="quick-actions">
              <h2 id="quick-actions" className="sr-only">Quick actions</h2>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" className="shadow-cta"><Link to="/admin/prospects" search={{ add: true }}><UserPlus className="size-4" aria-hidden />Add prospect</Link></Button>
                <Button asChild size="sm" variant="outline"><Link to="/admin/prospects"><MessageSquarePlus className="size-4" aria-hidden />Record interaction</Link></Button>
                <Button asChild size="sm" variant="outline"><Link to="/admin/import"><ListChecks className="size-4" aria-hidden />Create quote</Link></Button>
                <Button asChild size="sm" variant="outline"><Link to="/packages"><ShoppingBag className="size-4" aria-hidden />Create order</Link></Button>
                <Button asChild size="sm" variant="outline"><Link to="/admin/invoices/new"><FilePlus2 className="size-4" aria-hidden />New invoice</Link></Button>
                <Button asChild size="sm" variant="outline"><a href="#outstanding"><Wallet className="size-4" aria-hidden />Outstanding balances</a></Button>
              </div>
            </section>

            {d.campaign && (
              <section aria-labelledby="campaign" className="rounded-xl border border-border bg-card p-5" data-testid="campaign-progress">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="campaign" className="font-display text-lg font-semibold">{d.campaign.name}</h2>
                  <p className="text-sm text-slate">{d.campaign.start_date} – {d.campaign.end_date} · {d.campaign.daysLeft} day{d.campaign.daysLeft === 1 ? "" : "s"} left</p>
                </div>
                <p className="mt-2 text-2xl font-semibold">{formatMoney(d.campaign.collectedCents)} <span className="text-base font-normal text-slate">of {formatMoney(d.campaign.target_cents)} collected</span></p>
                <div className="mt-3 h-3 rounded-full bg-surface" role="progressbar" aria-label="Campaign revenue progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={d.campaign.percent}>
                  <div className="h-full rounded-full bg-primary" style={{ width: `${d.campaign.percent}%` }} />
                </div>
                <p className="mt-2 text-sm text-slate">{d.campaign.percent}% · {formatMoney(d.campaign.remainingCents)} to go. Counts net collections only.</p>
              </section>
            )}

            <section aria-labelledby="revenue-overview">
              <h2 id="revenue-overview" className="font-display text-xl font-semibold">Revenue overview</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Metric testId="metric-gross" label="Gross captured" value={money(d.metrics.grossCapturedCents)} hint="Payments successfully captured" />
                <Metric testId="metric-refunds" label="Refunds & reversals" value={money(d.metrics.refundsCents)} />
                <Metric testId="metric-net" label="Net collections" value={money(d.metrics.netCollectionsCents)} hint="Captured less refunds and reversals" />
                <Metric testId="metric-receivables" label="Outstanding receivables" value={money(d.metrics.receivablesCents)} hint="Issued invoices not yet paid" />
                <Metric testId="metric-pipeline" label="Open pipeline" value={money(d.metrics.pipelineCents)} hint="Potential sales — not collected" />
                <Metric testId="metric-weighted" label="Weighted pipeline" value={money(d.metrics.weightedPipelineCents)} hint="Value × win probability" />
                <Metric testId="metric-deal" label="Average deal size" value={money(d.metrics.averageDealCents)} />
                <Metric testId="metric-conversion" label="Conversion rate" value={d.metrics.conversionRate === null ? "—" : `${Math.round(d.metrics.conversionRate * 100)}%`} hint="Won ÷ (won + lost)" />
                <Metric testId="metric-orders" label="Active orders" value={String(d.metrics.activeOrders)} />
                <Metric testId="metric-projects" label="Active projects" value={String(d.metrics.activeProjects)} />
              </div>
              <div className="mt-8 grid gap-8 lg:grid-cols-2">
                <div>
                  <h3 className="font-medium">Collections, last 6 months</h3>
                  <ul className="mt-4 space-y-2">
                    {d.trend.map((t) => (
                      <li key={t.month} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                        <span className="text-slate">{monthLabel(t.month)}</span>
                        <span className="h-2.5 rounded-full bg-surface"><span className="block h-full rounded-full bg-primary" style={{ width: `${(Math.max(0, t.netCents) / max) * 100}%` }} /></span>
                        <span className="tabular-nums">{formatMoney(t.netCents)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-medium">Recent transactions</h3>
                  {d.recentTransactions.length === 0 ? <p className="mt-4 text-sm text-slate">No captured payments yet.</p> : (
                    <ul className="mt-4 divide-y divide-border text-sm">
                      {d.recentTransactions.map((t) => (
                        <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2">
                          <Link to="/admin/quotes/$id" params={{ id: t.quoteId }} className="min-w-0 truncate hover:underline">{t.client} · {t.invoiceNumber}</Link>
                          <span className={`tabular-nums ${t.kind === "refund" ? "text-destructive" : ""}`}>{t.kind === "refund" ? "−" : ""}{formatMoney(t.amountCents)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <div id="outstanding" className="mt-8 scroll-mt-24">
                <h3 className="font-medium">Outstanding balances</h3>
                {d.outstanding.length === 0 ? <p className="mt-4 text-sm text-slate">Nothing is owed right now.</p> : (
                  <ul className="mt-4 divide-y divide-border text-sm">
                    {d.outstanding.map((i) => (
                      <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2">
                        <Link to="/admin/quotes/$id" params={{ id: i.quoteId }} className="min-w-0 truncate hover:underline">{i.client} · {i.invoiceNumber}{i.dueDate ? ` · due ${i.dueDate}` : ""}</Link>
                        <span className="flex items-center gap-2"><Badge variant="outline">{i.status.replace("_", " ")}</Badge><span className="tabular-nums">{formatMoney(i.dueCents)}</span></span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section aria-labelledby="sales-pipeline">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="sales-pipeline" className="font-display text-xl font-semibold">Sales pipeline</h2>
                <Link to="/admin/prospects" className="text-sm text-primary hover:underline">Open prospects</Link>
              </div>
              <ul className="mt-4 grid gap-3 sm:grid-cols-4 lg:grid-cols-7">
                {PIPELINE_STAGES.map((s) => {
                  const c = d.stageCounts[s.id] ?? { count: 0, valueCents: 0 };
                  return (
                    <li key={s.id} className="rounded-lg border border-border bg-card p-3" data-testid={`stage-${s.id}`}>
                      <p className="text-xs text-slate">{s.label}</p>
                      <p className="mt-1 text-lg font-semibold">{c.count}</p>
                      <p className="text-xs text-slate">{formatMoney(c.valueCents)}</p>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section aria-labelledby="orders-projects">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="orders-projects" className="font-display text-xl font-semibold">Orders and projects</h2>
                <Link to="/admin/orders" className="text-sm text-primary hover:underline">All package orders</Link>
              </div>
              {exceptions.length > 0 && <p role="alert" className="mt-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{exceptions.length} order{exceptions.length > 1 ? "s need" : " needs"} attention: project kickoff failed after payment.</p>}
              {d.orders.length === 0 ? <p className="mt-4 text-sm text-slate">No package orders yet.</p> : (
                <ul className="mt-4 divide-y divide-border text-sm">
                  {d.orders.map((o) => (
                    <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2">
                      <Link to="/admin/quotes/$id" params={{ id: o.quoteId }} className="min-w-0 truncate hover:underline">{o.orderNumber} · {o.name}</Link>
                      <span className="flex items-center gap-2">
                        <Badge variant={o.status === "activation_failed" ? "destructive" : "outline"}>{o.status === "pending_payment" ? "awaiting payment" : o.status.replace("_", " ")}</Badge>
                        <span className="tabular-nums">{formatMoney(o.paidCents)} / {formatMoney(o.totalCents)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </Section>
    </>
  );
}
