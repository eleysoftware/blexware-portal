import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PageHero } from "@/components/PageHero";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/documents/types";
import { INTERACTION_KINDS, PIPELINE_STAGES, type PipelineStage } from "@/lib/revenue";
import { createProspect, listProspects, moveProspectStage, recordInteraction, type Prospect } from "@/lib/revenue.functions";

export const Route = createFileRoute("/_authenticated/admin/prospects")({
  validateSearch: (search: Record<string, unknown>): { add?: boolean } => (search["add"] === true || search["add"] === "true" ? { add: true } : {}),
  head: () => ({ meta: [{ title: "Prospects — BLEXware team" }, { name: "description", content: "Lightweight CRM for prospects and conversations." }, { name: "robots", content: "noindex" }, { property: "og:title", content: "Prospects — BLEXware" }, { property: "og:description", content: "Team CRM." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ProspectsPage,
});

const selectClass = "h-9 rounded-md border border-input bg-background px-2 text-sm";

function ProspectsPage() {
  const search = Route.useSearch();
  const qc = useQueryClient();
  const list = useServerFn(listProspects);
  const prospects = useQuery({ queryKey: ["prospects"], queryFn: () => list() });
  const [adding, setAdding] = useState(search.add === true);
  const [stageFilter, setStageFilter] = useState<string>("open");
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["prospects"] }); void qc.invalidateQueries({ queryKey: ["revenue-dashboard"] }); };
  const rows = (prospects.data ?? []).filter((p) => stageFilter === "all" || (stageFilter === "open" ? !["won", "lost"].includes(p.stage) : p.stage === stageFilter));
  return (
    <>
      <PageHero eyebrow="Team portal" title="Prospects" description="Everyone you're talking to, where each conversation stands, and what was said last." />
      <Section>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Label htmlFor="stage-filter" className="text-sm text-slate">Show</Label>
            <select id="stage-filter" className={selectClass} value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
              <option value="open">Open prospects</option>
              <option value="all">Everyone</option>
              {PIPELINE_STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          {!adding && <Button size="sm" className="shadow-cta" onClick={() => setAdding(true)}>Add prospect</Button>}
        </div>
        {adding && <AddProspectForm onDone={() => { setAdding(false); refresh(); }} onCancel={() => setAdding(false)} />}
        {prospects.isPending && <p className="text-slate">Loading prospects…</p>}
        {prospects.isError && <p role="alert" className="text-destructive">{prospects.error.message}</p>}
        {prospects.data && rows.length === 0 && <p className="text-slate">No prospects here yet.</p>}
        <ul className="space-y-4">
          {rows.map((p) => <ProspectCard key={p.id} prospect={p} onChange={refresh} />)}
        </ul>
      </Section>
    </>
  );
}

function AddProspectForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const create = useServerFn(createProspect);
  const m = useMutation({ mutationFn: create, onSuccess: () => { toast.success("Prospect added."); onDone(); }, onError: (e: Error) => toast.error(e.message) });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "");
    m.mutate({ data: {
      name: s("name"), businessName: s("businessName"), email: s("email"), phone: s("phone"), website: s("website"), notes: s("notes"),
      estimatedValueCents: Math.round(Number(s("value") || 0) * 100), probability: Math.min(100, Math.max(0, Math.round(Number(s("probability") || 0)))),
    } });
  };
  return (
    <form onSubmit={submit} aria-label="Add prospect" className="mb-8 grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-2">
      <div className="space-y-1.5"><Label htmlFor="p-name">Name</Label><Input id="p-name" name="name" required maxLength={200} /></div>
      <div className="space-y-1.5"><Label htmlFor="p-biz">Business name</Label><Input id="p-biz" name="businessName" maxLength={200} /></div>
      <div className="space-y-1.5"><Label htmlFor="p-email">Email</Label><Input id="p-email" name="email" type="email" /></div>
      <div className="space-y-1.5"><Label htmlFor="p-phone">Phone</Label><Input id="p-phone" name="phone" type="tel" /></div>
      <div className="space-y-1.5"><Label htmlFor="p-web">Website</Label><Input id="p-web" name="website" /></div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label htmlFor="p-value">Estimated value ($)</Label><Input id="p-value" name="value" type="number" min={0} step="0.01" defaultValue="0" /></div>
        <div className="space-y-1.5"><Label htmlFor="p-prob">Win probability (%)</Label><Input id="p-prob" name="probability" type="number" min={0} max={100} defaultValue="10" /></div>
      </div>
      <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="p-notes">Notes</Label><Textarea id="p-notes" name="notes" rows={2} /></div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={m.isPending}>Save prospect</Button>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function ProspectCard({ prospect: p, onChange }: { prospect: Prospect; onChange: () => void }) {
  const move = useServerFn(moveProspectStage);
  const record = useServerFn(recordInteraction);
  const [kind, setKind] = useState<(typeof INTERACTION_KINDS)[number]>("call");
  const [summary, setSummary] = useState("");
  const stage = useMutation({ mutationFn: move, onSuccess: () => { toast.success("Stage updated."); onChange(); }, onError: (e: Error) => toast.error(e.message) });
  const log = useMutation({ mutationFn: record, onSuccess: () => { toast.success("Interaction recorded."); setSummary(""); onChange(); }, onError: (e: Error) => toast.error(e.message) });
  const stageId = `stage-${p.id}`;
  return (
    <li data-testid={`prospect-${p.id}`} className="rounded-xl border border-border bg-card p-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-semibold">{p.name}{p.business_name ? <span className="font-normal text-slate"> · {p.business_name}</span> : null}</h2>
          <p className="mt-1 text-sm text-slate">
            {[p.email, p.phone, p.website].filter(Boolean).join(" · ") || "No contact details yet"}
          </p>
          <p className="mt-1 text-sm">{formatMoney(p.estimated_value_cents)} · {p.probability}% likely</p>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={stageId} className="text-xs text-slate">Stage</Label>
          <select id={stageId} className={selectClass} value={p.stage} disabled={stage.isPending} onChange={(e) => stage.mutate({ data: { prospectId: p.id, stage: e.target.value as PipelineStage } })}>
            {PIPELINE_STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
      </div>
      {p.notes && <p className="mt-3 whitespace-pre-line text-sm text-slate">{p.notes}</p>}
      <form className="mt-4 grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)_auto]" aria-label={`Record interaction with ${p.name}`}
        onSubmit={(e) => { e.preventDefault(); log.mutate({ data: { prospectId: p.id, kind, summary } }); }}>
        <select aria-label="Interaction type" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          {INTERACTION_KINDS.map((k) => <option key={k} value={k}>{k[0]?.toUpperCase()}{k.slice(1)}</option>)}
        </select>
        <Input aria-label="What happened" placeholder="What happened?" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={4000} />
        <Button type="submit" variant="outline" size="sm" disabled={log.isPending || !summary.trim()}>Record interaction</Button>
      </form>
      {p.interactions.length > 0 && (
        <ul className="mt-4 space-y-2 border-l border-border pl-4 text-sm">
          {p.interactions.slice(0, 5).map((i) => (
            <li key={i.id}><span className="font-medium capitalize">{i.kind}</span> <span className="text-slate">· {new Date(i.occurred_at).toLocaleDateString()}</span><p>{i.summary}</p></li>
          ))}
        </ul>
      )}
    </li>
  );
}
