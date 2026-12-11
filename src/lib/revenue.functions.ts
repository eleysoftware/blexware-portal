import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { guarded } from "@/lib/errors";
import { interactionInputSchema, prospectInputSchema, stageSchema } from "@/lib/revenue";
import type { RevenueDashboard } from "@/lib/revenue.server";

export interface Prospect {
  id: string; name: string; business_name: string | null; email: string | null; phone: string | null; website: string | null;
  stage: string; estimated_value_cents: number; probability: number; notes: string | null; quote_id: string | null;
  closed_at: string | null; created_at: string; updated_at: string;
  interactions: { id: string; kind: string; summary: string; occurred_at: string }[];
}

export const getRevenueDashboard = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(
  guarded("getRevenueDashboard", "loading the dashboard", async ({ context }): Promise<RevenueDashboard> => {
    const { adminDb, requireAdmin } = await import("@/lib/blex.server");
    await requireAdmin(context.supabase, context.userId);
    const { loadRevenueDashboard } = await import("@/lib/revenue.server");
    return loadRevenueDashboard(adminDb());
  }),
);

export const listProspects = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(
  guarded("listProspects", "loading prospects", async ({ context }): Promise<Prospect[]> => {
    const { adminDb, requireAdmin } = await import("@/lib/blex.server");
    await requireAdmin(context.supabase, context.userId);
    const { data, error } = await adminDb().from("prospects")
      .select("*, interactions:prospect_interactions(id,kind,summary,occurred_at)")
      .order("updated_at", { ascending: false }).limit(500);
    if (error) throw new Error(error.message);
    return (data ?? []).map((p) => ({
      ...(p as Prospect),
      estimated_value_cents: Number(p.estimated_value_cents),
      interactions: [...((p.interactions ?? []) as Prospect["interactions"])].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)),
    }));
  }),
);

export const createProspect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => prospectInputSchema.parse(d))
  .handler(guarded("createProspect", "adding the prospect", async ({ context, data }) => {
    const { adminDb, requireAdmin, writeAudit } = await import("@/lib/blex.server");
    await requireAdmin(context.supabase, context.userId);
    const { data: row, error } = await adminDb().from("prospects").insert({
      name: data.name, business_name: data.businessName, email: data.email, phone: data.phone, website: data.website,
      estimated_value_cents: data.estimatedValueCents, probability: data.probability, notes: data.notes, created_by: context.userId,
    }).select("id").single();
    if (error || !row) throw new Error(error?.message ?? "Could not add prospect");
    await writeAudit({ actorId: context.userId, action: "prospect.created", entity: "prospect", entityId: String(row.id) });
    return { id: String(row.id) };
  }));

export const moveProspectStage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ prospectId: z.string().uuid(), stage: stageSchema }).parse(d))
  .handler(guarded("moveProspectStage", "moving the prospect", async ({ context, data }) => {
    const { adminDb, requireAdmin, writeAudit } = await import("@/lib/blex.server");
    await requireAdmin(context.supabase, context.userId);
    const closed = data.stage === "won" || data.stage === "lost";
    const patch: Record<string, unknown> = { stage: data.stage, closed_at: closed ? new Date().toISOString() : null };
    if (data.stage === "won") patch["probability"] = 100;
    if (data.stage === "lost") patch["probability"] = 0;
    const { error } = await adminDb().from("prospects").update(patch).eq("id", data.prospectId);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: context.userId, action: "prospect.stage_changed", entity: "prospect", entityId: data.prospectId, metadata: { stage: data.stage } });
    return { ok: true };
  }));

export const recordInteraction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => interactionInputSchema.parse(d))
  .handler(guarded("recordInteraction", "saving the interaction", async ({ context, data }) => {
    const { adminDb, requireAdmin } = await import("@/lib/blex.server");
    await requireAdmin(context.supabase, context.userId);
    const db = adminDb();
    const { error } = await db.from("prospect_interactions").insert({ prospect_id: data.prospectId, kind: data.kind, summary: data.summary, author_id: context.userId });
    if (error) throw new Error(error.message);
    await db.from("prospects").update({ updated_at: new Date().toISOString() }).eq("id", data.prospectId);
    return { ok: true };
  }));
