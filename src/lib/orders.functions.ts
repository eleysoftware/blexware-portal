import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { guarded } from "@/lib/errors";
import type { PackageOrder } from "@/lib/orders";

export const listPackageOrders = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(
  guarded("listPackageOrders", "loading orders", async ({ context }): Promise<PackageOrder[]> => {
    const { adminDb, requireAdmin } = await import("@/lib/blex.server");
    await requireAdmin(context.supabase, context.userId);
    const { data, error } = await adminDb().from("orders").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []) as PackageOrder[];
  }),
);
export const retryOrderActivation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ orderId: z.string().uuid() }).parse(data))
  .handler(guarded("retryOrderActivation", "starting the project", async ({ context, data }) => {
    const { adminDb, requireAdmin, writeAudit } = await import("@/lib/blex.server");
    await requireAdmin(context.supabase, context.userId);
    const { data: order, error } = await adminDb().from("orders").select("quote_id").eq("id", data.orderId).single();
    if (error || !order) throw new Error("Order not found");
    const { activatePackageOrder } = await import("@/lib/orders.server");
    const result = await activatePackageOrder(String(order.quote_id));
    await writeAudit({ actorId: context.userId, action: "order.activation_retried", entity: "order", entityId: data.orderId });
    return result;
  }));
