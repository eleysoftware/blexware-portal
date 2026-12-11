import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PageHero } from "@/components/PageHero";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/documents/types";
import { orderBalance } from "@/lib/orders";
import { listPackageOrders, retryOrderActivation } from "@/lib/orders.functions";

export const Route = createFileRoute("/_authenticated/admin/orders")({
  head: () => ({ meta: [{ title: "Package orders — BLEXware team" }, { name: "description", content: "Review package purchases, captured payments and project kickoff exceptions." }, { name: "robots", content: "noindex" }, { property: "og:title", content: "Package orders — BLEXware" }, { property: "og:description", content: "Package order management." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: OrdersPage,
});
function OrdersPage() {
  const queryClient = useQueryClient();
  const list = useServerFn(listPackageOrders);
  const retry = useServerFn(retryOrderActivation);
  const orders = useQuery({ queryKey: ["package-orders"], queryFn: () => list() });
  const activate = useMutation({ mutationFn: retry, onSuccess: (result) => {
    if (result.activated) toast.success("Project kickoff is active.");
    else toast.error(result.error ?? "The required payment has not been captured yet.");
    void queryClient.invalidateQueries({ queryKey: ["package-orders"] });
    void queryClient.invalidateQueries({ queryKey: ["quotes"] });
  }, onError: (error: Error) => toast.error(error.message) });
  const rows = orders.data ?? [];
  const exceptions = rows.filter((o) => o.status === "activation_failed");
  return <>
    <PageHero eyebrow="Team portal" title="Package orders" description="Original package scope, payment progress, and project kickoff—all linked to your existing projects and invoices." />
    <Section tone="surface">
      <Button variant="outline" asChild><Link to="/admin">Back to team home</Link></Button>
      {orders.isPending && <p role="status" className="mt-6 text-slate">Loading orders…</p>}
      {orders.error && <p role="alert" className="mt-6 text-destructive">Unable to load orders. Please try again.</p>}
      {exceptions.length > 0 && <aside role="alert" className="mt-6 rounded-xl border border-destructive p-5"><h2 className="font-heading text-xl font-semibold">Kickoff needs attention</h2><p className="text-slate">{exceptions.length} paid order(s) need review. Payment remains recorded; retry kickoff below.</p></aside>}
      {!orders.isPending && !orders.error && rows.length === 0 && <p className="mt-6 text-slate">No package orders yet. New package checkouts will appear here.</p>}
      <div className="mt-6 grid gap-5">
        {rows.map((o) => <article key={o.id} data-testid={`order-${o.id}`} className="rounded-xl border border-border bg-background p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-slate">{o.order_number} · {new Date(o.created_at).toLocaleDateString()}</p><h2 className="font-heading text-xl font-semibold">{o.package_snapshot.name}</h2></div><Badge variant={o.status === "activation_failed" ? "destructive" : "secondary"}>{o.status.replaceAll("_", " ")}</Badge></div>
          <p className="mt-3 text-slate">{o.package_snapshot.summary}</p>
          <dl className="mt-5 grid gap-4 sm:grid-cols-4"><div><dt className="text-sm text-slate">Original total</dt><dd className="font-semibold">{formatMoney(Number(o.total_cents))}</dd></div><div><dt className="text-sm text-slate">Paid</dt><dd>{formatMoney(Number(o.amount_paid_cents))}</dd></div><div><dt className="text-sm text-slate">Remaining balance</dt><dd>{formatMoney(orderBalance(Number(o.total_cents), Number(o.amount_paid_cents)))}</dd></div><div><dt className="text-sm text-slate">Payment status</dt><dd>{o.payment_status.replaceAll("_", " ")}</dd></div></dl>
          {o.activation_error && <p role="alert" className="mt-4 text-destructive">{o.activation_error}</p>}
          {o.activated_at && <p className="mt-4 text-sm text-slate">Kickoff activated {new Date(o.activated_at).toLocaleString()}. Delivery sign-off remains a separate step.</p>}
          <div className="mt-5 flex flex-wrap gap-3"><Button variant="outline" asChild><Link to="/admin/quotes/$id" params={{ id: o.quote_id }}>View project & invoices</Link></Button>{o.status === "activation_failed" && <Button disabled={activate.isPending} onClick={() => activate.mutate({ data: { orderId: o.id } })}>Retry kickoff</Button>}</div>
        </article>)}
      </div>
      <p className="mt-6 text-sm text-slate">Showing the 100 most recent orders. Catalog changes never change an order’s original scope or price.</p>
    </Section>
  </>;
}
