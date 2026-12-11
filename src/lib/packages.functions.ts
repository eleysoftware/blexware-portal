import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { guarded, UserFacingError } from "@/lib/errors";
import { normalizePackageRow, packageInputSchema, type ServicePackage } from "@/lib/packages";

/** Active packages for the public site, in display order. */
export const listPublicPackages = createServerFn({ method: "GET" }).handler(
  guarded("listPublicPackages", "loading packages", async (): Promise<ServicePackage[]> => {
    const { adminDb } = await import("@/lib/blex.server");
    const { data, error } = await adminDb()
      .from("service_packages")
      .select("*")
      .eq("active", true)
      .order("display_order")
      .order("name");
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => normalizePackageRow(row as Record<string, unknown>));
  }),
);

/** Every package, active or not. Admins only. */
export const listAllPackages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    guarded("listAllPackages", "loading the catalog", async ({ context }): Promise<ServicePackage[]> => {
      const { adminDb, requireAdmin } = await import("@/lib/blex.server");
      await requireAdmin(context.supabase, context.userId);
      const { data, error } = await adminDb().from("service_packages").select("*").order("display_order").order("name");
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => normalizePackageRow(row as Record<string, unknown>));
    }),
  );

/** Creates or updates a package. Admins only; packages are deactivated, never deleted, so history stays intact. */
export const savePackage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => packageInputSchema.parse(data))
  .handler(
    guarded("savePackage", "saving the package", async ({ data, context }): Promise<{ id: string }> => {
      const { adminDb, requireAdmin, writeAudit } = await import("@/lib/blex.server");
      await requireAdmin(context.supabase, context.userId);
      const { id, ...fields } = data;
      const db = adminDb();
      const result = id
        ? await db.from("service_packages").update(fields).eq("id", id).select("id").single()
        : await db.from("service_packages").insert(fields).select("id").single();
      if (result.error) {
        if (result.error.code === "23505") throw new UserFacingError("Another package already uses that web address (slug).");
        throw new Error(result.error.message);
      }
      const savedId = (result.data as { id: string }).id;
      await writeAudit({
        actorId: context.userId,
        action: id ? "package.updated" : "package.created",
        entity: "service_package",
        entityId: savedId,
        metadata: { slug: fields.slug, base_price_cents: fields.base_price_cents, active: fields.active },
      });
      return { id: savedId };
    }),
  );
