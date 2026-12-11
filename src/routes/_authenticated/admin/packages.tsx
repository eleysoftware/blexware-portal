import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { PageHero } from "@/components/PageHero";
import { Section } from "@/components/Section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/documents/types";
import {
  PAYMENT_OPTIONS,
  PAYMENT_OPTION_LABELS,
  formatAddOnLines,
  formatPackagePrice,
  packageInputSchema,
  parseAddOnLines,
  paymentPlan,
  type PaymentOption,
  type ServicePackage,
} from "@/lib/packages";
import { listAllPackages, savePackage } from "@/lib/packages.functions";

export const Route = createFileRoute("/_authenticated/admin/packages")({
  head: () => ({
    meta: [{ title: "Packages & pricing — BLEXware team" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminPackagesPage,
});

type Form = {
  id?: string;
  slug: string;
  name: string;
  category: string;
  summary: string;
  description: string;
  features: string;
  deliverables: string;
  price: string;
  price_is_starting_at: boolean;
  active: boolean;
  featured: boolean;
  display_order: string;
  delivery_timeframe: string;
  payment_options: PaymentOption[];
  deposit_type: "percent" | "fixed";
  deposit_value: string;
  payment_terms: string;
  requires_custom_quote: boolean;
  add_ons: string;
};

const emptyForm: Form = {
  slug: "",
  name: "",
  category: "General",
  summary: "",
  description: "",
  features: "",
  deliverables: "",
  price: "",
  price_is_starting_at: false,
  active: true,
  featured: false,
  display_order: "10",
  delivery_timeframe: "",
  payment_options: ["full"],
  deposit_type: "percent",
  deposit_value: "50",
  payment_terms: "",
  requires_custom_quote: false,
  add_ons: "",
};

function toForm(p: ServicePackage): Form {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    summary: p.summary,
    description: p.description ?? "",
    features: p.features.join("\n"),
    deliverables: p.deliverables.join("\n"),
    price: String(p.base_price_cents / 100),
    price_is_starting_at: p.price_is_starting_at,
    active: p.active,
    featured: p.featured,
    display_order: String(p.display_order),
    delivery_timeframe: p.delivery_timeframe ?? "",
    payment_options: p.payment_options,
    deposit_type: p.deposit_type,
    deposit_value: p.deposit_type === "fixed" ? String(p.deposit_value / 100) : String(p.deposit_value),
    payment_terms: p.payment_terms ?? "",
    requires_custom_quote: p.requires_custom_quote,
    add_ons: formatAddOnLines(p.add_ons),
  };
}

const splitLines = (text: string) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const toCents = (value: string) => Math.round(Number(value || 0) * 100);

function fromForm(f: Form) {
  return packageInputSchema.parse({
    ...(f.id ? { id: f.id } : {}),
    slug: f.slug,
    name: f.name,
    category: f.category,
    summary: f.summary,
    description: f.description.trim() || null,
    features: splitLines(f.features),
    deliverables: splitLines(f.deliverables),
    base_price_cents: toCents(f.price),
    price_is_starting_at: f.price_is_starting_at,
    active: f.active,
    featured: f.featured,
    display_order: Number(f.display_order || 0),
    delivery_timeframe: f.delivery_timeframe.trim() || null,
    payment_options: f.payment_options,
    deposit_type: f.deposit_type,
    deposit_value: f.deposit_type === "fixed" ? toCents(f.deposit_value) : Math.round(Number(f.deposit_value || 0)),
    payment_terms: f.payment_terms.trim() || null,
    requires_custom_quote: f.requires_custom_quote,
    add_ons: parseAddOnLines(f.add_ons),
  });
}

function firstIssue(error: unknown): string {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues: { path: (string | number)[]; message: string }[] }).issues;
    const first = issues[0];
    if (first) return `${first.path.join(".") || "Form"}: ${first.message}`;
  }
  return error instanceof Error ? error.message : "Please check the form.";
}

function AdminPackagesPage() {
  const queryClient = useQueryClient();
  const fetchAll = useServerFn(listAllPackages);
  const save = useServerFn(savePackage);
  const packages = useQuery({ queryKey: ["packages", "admin"], queryFn: () => fetchAll() });
  const [form, setForm] = useState<Form | null>(null);

  const mutation = useMutation({
    mutationFn: (input: ReturnType<typeof fromForm>) => save({ data: input }),
    onSuccess: async () => {
      toast.success("Package saved.");
      setForm(null);
      await queryClient.invalidateQueries({ queryKey: ["packages"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save the package."),
  });

  const submit = () => {
    if (!form) return;
    try {
      mutation.mutate(fromForm(form));
    } catch (e) {
      toast.error(firstIssue(e));
    }
  };

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));

  let preview: string | null = null;
  if (form) {
    try {
      const parsed = fromForm(form);
      const opt = parsed.payment_options.includes("deposit") ? "deposit" : parsed.payment_options[0] ?? "full";
      const plan = paymentPlan(parsed, opt);
      preview = plan.payableOnline
        ? `${PAYMENT_OPTION_LABELS[opt]}: ${formatMoney(plan.dueNowCents)} due now, ${formatMoney(plan.remainingCents)} remaining.`
        : "No online payment — handled through a custom quote or terms.";
    } catch {
      preview = null;
    }
  }

  return (
    <>
      <PageHero eyebrow="Team" title="Packages & pricing" description="Manage what's offered on the Packages & Pricing page. Turn a package off instead of deleting it, so past orders keep their details." />
      <Section>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" asChild>
            <Link to="/admin">Back to team home</Link>
          </Button>
          <Button size="sm" className="shadow-cta" onClick={() => setForm({ ...emptyForm })}>
            New package
          </Button>
        </div>
        {packages.isPending ? <p className="text-slate">Loading packages…</p> : null}
        {packages.isError ? <p className="text-destructive">{packages.error.message}</p> : null}
        <ul className="divide-y divide-border rounded-xl border border-border bg-background">
          {(packages.data ?? []).map((p) => (
            <li key={p.id} data-testid={`admin-package-${p.slug}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 p-4">
              <div className="min-w-0">
                <p className="truncate font-semibold text-headline">{p.name}</p>
                <p className="text-sm text-slate">
                  {formatPackagePrice(p)} · {p.payment_options.map((o) => PAYMENT_OPTION_LABELS[o]).join(", ")}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {p.active ? <Badge variant="secondary">Shown</Badge> : <Badge variant="outline">Hidden</Badge>}
                  {p.featured ? <Badge variant="secondary">Featured</Badge> : null}
                  {p.requires_custom_quote ? <Badge variant="outline">Custom quote</Badge> : null}
                </div>
              </div>
              <Button size="sm" className="bg-success text-primary-foreground hover:bg-success/90" onClick={() => setForm(toForm(p))} aria-label={`Edit ${p.name}`}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      </Section>

      <Dialog open={form !== null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Edit package" : "New package"}</DialogTitle>
          </DialogHeader>
          {form ? (
            <div className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="pkg-name" label="Name"><Input id="pkg-name" value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
                <Field id="pkg-slug" label="Web address (slug)"><Input id="pkg-slug" value={form.slug} onChange={(e) => set("slug", e.target.value)} placeholder="website-starter" /></Field>
                <Field id="pkg-category" label="Category"><Input id="pkg-category" value={form.category} onChange={(e) => set("category", e.target.value)} /></Field>
                <Field id="pkg-time" label="Delivery timeframe"><Input id="pkg-time" value={form.delivery_timeframe} onChange={(e) => set("delivery_timeframe", e.target.value)} placeholder="3–4 weeks" /></Field>
                <Field id="pkg-price" label="Price (USD)"><Input id="pkg-price" inputMode="decimal" value={form.price} onChange={(e) => set("price", e.target.value)} /></Field>
                <Field id="pkg-order" label="Display order"><Input id="pkg-order" inputMode="numeric" value={form.display_order} onChange={(e) => set("display_order", e.target.value)} /></Field>
              </div>
              <Field id="pkg-summary" label="Summary"><Textarea id="pkg-summary" rows={2} value={form.summary} onChange={(e) => set("summary", e.target.value)} /></Field>
              <Field id="pkg-features" label="Features (one per line)"><Textarea id="pkg-features" rows={4} value={form.features} onChange={(e) => set("features", e.target.value)} /></Field>
              <Field id="pkg-deliverables" label="Deliverables (one per line)"><Textarea id="pkg-deliverables" rows={3} value={form.deliverables} onChange={(e) => set("deliverables", e.target.value)} /></Field>
              <Field id="pkg-addons" label='Optional add-ons (one per line, "Name | price")'><Textarea id="pkg-addons" rows={2} value={form.add_ons} onChange={(e) => set("add_ons", e.target.value)} /></Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Toggle label="Show on the website" checked={form.active} onChange={(v) => set("active", v)} />
                <Toggle label="Featured" checked={form.featured} onChange={(v) => set("featured", v)} />
                <Toggle label='Show as "Starting at"' checked={form.price_is_starting_at} onChange={(v) => set("price_is_starting_at", v)} />
                <Toggle label="Requires a custom quote" checked={form.requires_custom_quote} onChange={(v) => set("requires_custom_quote", v)} />
              </div>

              <fieldset className="rounded-lg border border-border p-4">
                <legend className="px-1 text-sm font-semibold">Payment options customers can choose</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {PAYMENT_OPTIONS.map((opt) => (
                    <label key={opt} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={form.payment_options.includes(opt)}
                        onCheckedChange={(v) =>
                          set("payment_options", v ? [...form.payment_options, opt] : form.payment_options.filter((o) => o !== opt))
                        }
                      />
                      {PAYMENT_OPTION_LABELS[opt]}
                    </label>
                  ))}
                </div>
                {form.payment_options.includes("deposit") ? (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Field id="pkg-dep-type" label="Deposit type">
                      <select id="pkg-dep-type" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={form.deposit_type} onChange={(e) => set("deposit_type", e.target.value === "fixed" ? "fixed" : "percent")}>
                        <option value="percent">Percent of price</option>
                        <option value="fixed">Fixed amount (USD)</option>
                      </select>
                    </Field>
                    <Field id="pkg-dep" label={form.deposit_type === "percent" ? "Deposit (%)" : "Deposit (USD)"}>
                      <Input id="pkg-dep" inputMode="decimal" value={form.deposit_value} onChange={(e) => set("deposit_value", e.target.value)} />
                    </Field>
                  </div>
                ) : null}
                <div className="mt-4">
                  <Field id="pkg-terms" label="Payment terms shown to customers"><Textarea id="pkg-terms" rows={2} value={form.payment_terms} onChange={(e) => set("payment_terms", e.target.value)} /></Field>
                </div>
                {preview ? <p className="mt-3 text-sm text-slate" data-testid="package-payment-preview">{preview}</p> : null}
              </fieldset>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
            <Button className="shadow-cta" onClick={submit} disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save package"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}
