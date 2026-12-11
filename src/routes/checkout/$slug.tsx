import { useEffect, useState } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Lock } from "lucide-react";
import { toast } from "sonner";

import { PageHero } from "@/components/PageHero";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { getCheckoutPackage, startPackageCheckout } from "@/lib/checkout.functions";
import { formatMoney } from "@/lib/documents/types";
import { describeDeposit, paymentPlan } from "@/lib/packages";

const checkoutPackageQuery = (slug: string) =>
  queryOptions({
    queryKey: ["checkout-package", slug],
    queryFn: async () => {
      const pkg = await getCheckoutPackage({ data: { slug } });
      if (!pkg) throw notFound();
      return pkg;
    },
  });

export const Route = createFileRoute("/checkout/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(checkoutPackageQuery(params.slug)),
  head: ({ loaderData }) => {
    const title = loaderData ? `Checkout — ${loaderData.name} | BLEXware` : "Checkout | BLEXware";
    const description = "Secure checkout for a BLEXware service package. Pay in full or start with a deposit.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: "noindex" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: CheckoutPage,
  errorComponent: () => (
    <Section>
      <p className="text-center text-slate">
        Checkout couldn't load right now. Please refresh, or{" "}
        <Link to="/free-quote" className="text-primary underline">request a quote</Link>.
      </p>
    </Section>
  ),
  notFoundComponent: () => (
    <Section>
      <p className="text-center text-slate">
        That package isn't available. <Link to="/packages" className="text-primary underline">See all packages</Link>.
      </p>
    </Section>
  ),
});

function CheckoutPage() {
  const { slug } = Route.useParams();
  const { data: pkg } = useSuspenseQuery(checkoutPackageQuery(slug));
  const navigate = useNavigate();
  const start = useServerFn(startPackageCheckout);
  const options = pkg.payment_options.filter((o): o is "full" | "deposit" => o === "full" || o === "deposit");
  const [option, setOption] = useState<"full" | "deposit">(options.includes("deposit") ? "deposit" : "full");
  const [form, setForm] = useState({ contactName: "", contactEmail: "", company: "", phone: "", notes: "" });

  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    void supabase.auth.getSession().then(({ data }) => {
      const email = data.session?.user.email;
      if (email) setForm((f) => (f.contactEmail ? f : { ...f, contactEmail: email }));
    });
  }, []);

  const mutation = useMutation({
    mutationFn: () => start({ data: { slug, option, ...form } }),
    onSuccess: ({ payToken }) => void navigate({ to: "/invoice/$token", params: { token: payToken }, search: { return: "" } }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Checkout couldn't start. Please try again."),
  });

  if (pkg.requires_custom_quote || options.length === 0) {
    return (
      <Section>
        <p className="text-center text-slate">
          {pkg.name} is priced with a custom quote.{" "}
          <Link to="/free-quote" className="text-primary underline">Request your quote</Link>.
        </p>
      </Section>
    );
  }

  const plan = paymentPlan(pkg, option);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <>
      <PageHero eyebrow="Checkout" title={pkg.name} description={pkg.summary} />
      <Section tone="surface">
        <form
          className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <div className="space-y-6 rounded-xl border border-border bg-background p-7 shadow-card">
            <fieldset className="space-y-3">
              <legend className="text-lg font-semibold text-headline">How would you like to pay?</legend>
              <RadioGroup value={option} onValueChange={(v) => setOption(v as "full" | "deposit")}>
                {options.map((o) => {
                  const p = paymentPlan(pkg, o);
                  return (
                    <Label key={o} htmlFor={`opt-${o}`} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4">
                      <RadioGroupItem id={`opt-${o}`} value={o} className="mt-1" />
                      <span>
                        <span className="block font-semibold text-headline">
                          {o === "full" ? `Pay in full — ${formatMoney(p.totalCents)}` : `Start with a deposit — ${formatMoney(p.dueNowCents)}`}
                        </span>
                        <span className="block text-sm font-normal text-slate">
                          {o === "full" ? "Nothing more to pay later." : `${describeDeposit(pkg)} today, ${formatMoney(p.remainingCents)} invoiced later.`}
                        </span>
                      </span>
                    </Label>
                  );
                })}
              </RadioGroup>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="co-name">Your name</Label>
                <Input id="co-name" required autoComplete="name" value={form.contactName} onChange={set("contactName")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="co-email">Email</Label>
                <Input id="co-email" type="email" required autoComplete="email" value={form.contactEmail} onChange={set("contactEmail")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="co-company">Company (optional)</Label>
                <Input id="co-company" autoComplete="organization" value={form.company} onChange={set("company")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="co-phone">Phone (optional)</Label>
                <Input id="co-phone" type="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-notes">Anything we should know? (optional)</Label>
              <Textarea id="co-notes" rows={4} value={form.notes} onChange={set("notes")} />
            </div>
            <p className="text-xs text-slate">
              Use the email you'd like for your client portal. If you already work with us, use the same email and the
              project appears in your existing portal.
            </p>
          </div>
          <aside className="h-fit space-y-4 rounded-xl border border-border bg-background p-7 shadow-card" data-testid="checkout-summary">
            <h2 className="text-lg font-semibold text-headline">Order summary</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-slate">Package total</dt><dd className="font-medium">{formatMoney(plan.totalCents)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate">Due today</dt><dd className="text-lg font-bold text-headline">{formatMoney(plan.dueNowCents)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate">Due later</dt><dd className="font-medium">{formatMoney(plan.remainingCents)}</dd></div>
            </dl>
            {pkg.payment_terms ? <p className="text-xs text-slate">{pkg.payment_terms}</p> : null}
            <Button type="submit" className="w-full shadow-cta" disabled={!ready || mutation.isPending}>
              {mutation.isPending ? "Preparing payment…" : `Continue to payment`}
            </Button>
            <p className="flex items-center gap-1.5 text-xs text-slate"><Lock className="size-3.5" aria-hidden="true" /> You'll pay securely on the next screen.</p>
          </aside>
        </form>
      </Section>
    </>
  );
}
