import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Clock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  describeDeposit,
  formatPackagePrice,
  paymentPlan,
  type ServicePackage,
} from "@/lib/packages";
import { formatMoney } from "@/lib/documents/types";

export function PackageCard({ pkg, compact = false }: { pkg: ServicePackage; compact?: boolean }) {
  const deposit = pkg.payment_options.includes("deposit") && !pkg.requires_custom_quote ? paymentPlan(pkg, "deposit") : null;
  return (
    <article
      data-testid={`package-${pkg.slug}`}
      className="card-lift flex h-full flex-col rounded-xl border border-border bg-background p-7 shadow-card"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{pkg.category}</p>
        {pkg.featured ? <Badge variant="secondary">Popular</Badge> : null}
      </div>
      <h3 className="mt-3 text-xl">{pkg.name}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate">{pkg.summary}</p>
      <p className="mt-5 text-3xl font-bold text-headline">{formatPackagePrice(pkg)}</p>
      <p className="mt-1 text-xs text-slate">
        {pkg.requires_custom_quote
          ? "Final price confirmed in a custom quote"
          : deposit
            ? `Or ${formatMoney(deposit.dueNowCents)} to start (${describeDeposit(pkg)}), ${formatMoney(deposit.remainingCents)} later`
            : "Paid in full at booking"}
      </p>
      {pkg.delivery_timeframe ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-slate">
          <Clock className="size-4 text-primary" aria-hidden="true" /> Typical delivery: {pkg.delivery_timeframe}
        </p>
      ) : null}
      {!compact ? (
        <ul className="mt-5 space-y-2">
          {pkg.features.map((f) => (
            <li key={f} className="flex gap-2 text-sm text-slate">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              {f}
            </li>
          ))}
        </ul>
      ) : null}
      {!compact && pkg.add_ons.length > 0 ? (
        <div className="mt-5 border-t border-border pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate">Optional add-ons</p>
          <ul className="mt-2 space-y-1 text-sm text-slate">
            {pkg.add_ons.map((a) => (
              <li key={a.name}>
                {a.name} — {formatMoney(a.price_cents)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {!compact && pkg.payment_terms ? <p className="mt-4 text-xs text-slate">{pkg.payment_terms}</p> : null}
      <div className="mt-auto pt-6">
        <Button asChild className="w-full shadow-cta">
          {pkg.requires_custom_quote ? (<Link to="/free-quote">
            Request a quote
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>) : (<Link to="/checkout/$slug" params={{ slug: pkg.slug }}>
            Get started
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>)}
        </Button>
      </div>
    </article>
  );
}
