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

      const { data: quote, error: quoteError } = await db
        .from("quotes")
        .insert({
          status: "invoicing",
          project_type: pkg.name,
          industry: "Not stated",
          services: [pkg.name],
          goals: data.notes || `Package purchase: ${pkg.name}`,
          budget: `${(pkg.base_price_cents / 100).toFixed(2)} USD package`,
          timeline: pkg.delivery_timeframe ?? "Not stated",
          contact_name: data.contactName,
          contact_email: data.contactEmail,
          company: data.company || null,
          phone: data.phone || null,
          consent: true,
          internal_notes: `Online package checkout — ${pkg.slug} (${data.option === "full" ? "paid in full" : "deposit"}).`,
        })
        .select("id")
        .single();
      if (quoteError || !quote) throw new Error(quoteError?.message ?? "Could not create the project");

      const today = new Date().toISOString().slice(0, 10);
      const rows = plan.map((entry) => ({
        quote_id: quote.id as string,
        agreement_id: null,
        sequence: entry.sequence,
        amount_cents: entry.amountCents,
        subtotal_cents: entry.amountCents,
        description: entry.label,
        line_items: [{ label: entry.label, amountCents: entry.amountCents }],
        // The balance stays a draft until the team schedules it after work starts.
        status: entry.payNow ? ("sent" as const) : ("draft" as const),
        issue_date: entry.payNow ? today : null,
        due_date: entry.payNow ? today : null,
        sent_at: entry.payNow ? new Date().toISOString() : null,
      }));
      const { data: invoices, error: invoiceError } = await db
        .from("invoices")
        .insert(rows)
        .select("sequence, pay_token");
      if (invoiceError || !invoices) throw new Error(invoiceError?.message ?? "Could not create the invoice");
      const first = invoices.find((inv) => Number(inv.sequence) === 1);
      if (!first) throw new Error("Invoice missing after checkout");

      await writeAudit({
        actorLabel: data.contactEmail,
        action: "package_checkout_started",
        entity: "quote",
        entityId: quote.id as string,
        metadata: { package: pkg.slug, option: data.option, due_now_cents: plan[0]?.amountCents ?? 0 },
      }).catch(() => undefined);

      return { payToken: String(first.pay_token) };
    }),
  );
