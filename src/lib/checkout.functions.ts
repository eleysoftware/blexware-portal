import { createServerFn } from "@tanstack/react-start";

import { guarded, UserFacingError } from "@/lib/errors";
import { checkoutInputSchema, checkoutInvoicePlan, normalizePackageRow, type ServicePackage } from "@/lib/packages";

/** One active package for the checkout page. */
export const getCheckoutPackage = createServerFn({ method: "GET" })
  .inputValidator((data: { slug: string }) => ({ slug: String(data?.slug ?? "").trim().slice(0, 120) }))
  .handler(
    guarded("getCheckoutPackage", "loading the package", async ({ data }): Promise<ServicePackage | null> => {
      const { adminDb } = await import("@/lib/blex.server");
      const { data: row, error } = await adminDb()
        .from("service_packages")
        .select("*")
        .eq("slug", data.slug)
        .eq("active", true)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return row ? normalizePackageRow(row as Record<string, unknown>) : null;
    }),
  );

/**
 * Starts a package purchase. Creates a normal project (quote) and invoices, then
 * returns the invoice pay link so payment runs through the existing PayPal path.
 * Amounts come only from the stored package. Returns nothing about other customers.
 */
export const startPackageCheckout = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => checkoutInputSchema.parse(data))
  .handler(
    guarded("startPackageCheckout", "starting checkout", async ({ data }): Promise<{ payToken: string }> => {
      const { adminDb, writeAudit } = await import("@/lib/blex.server");
      const db = adminDb();
      const { data: row } = await db
        .from("service_packages")
        .select("*")
        .eq("slug", data.slug)
        .eq("active", true)
        .maybeSingle();
      if (!row) throw new UserFacingError("That package isn't available right now.");
      const pkg = normalizePackageRow(row as Record<string, unknown>);
      if (pkg.requires_custom_quote || !pkg.payment_options.includes(data.option)) {
        throw new UserFacingError("That payment option isn't available for this package.");
      }
      const plan = checkoutInvoicePlan(pkg, data.option);

      // All three records commit together; no orphan project on invoice/order failure.
      const { data: payToken, error } = await db.rpc("create_package_checkout", {
        p_package_id: pkg.id, p_snapshot: pkg, p_option: data.option,
        p_contact: data, p_plan: plan,
      });
      if (error || !payToken) throw new Error(error?.message ?? "Could not start checkout");
      await writeAudit({ actorLabel: data.contactEmail, action: "package_checkout_started", entity: "order",
        metadata: { package: pkg.slug, option: data.option, due_now_cents: plan[0]?.amountCents ?? 0 },
      }).catch(() => undefined);

      return { payToken: String(payToken) };
    }),
  );
