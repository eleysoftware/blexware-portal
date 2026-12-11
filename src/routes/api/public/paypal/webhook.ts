import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/paypal/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { adminDb } = await import("@/lib/blex.server");
        const { createPaypalProvider } = await import("@/lib/payments/paypal.provider.server");
        const { getActiveEnvironment } = await import("@/lib/payments/service.server");

        const signatureHeaders = ["paypal-auth-algo", "paypal-cert-url", "paypal-transmission-id", "paypal-transmission-sig", "paypal-transmission-time"];
        if (!signatureHeaders.every((name) => request.headers.get(name))) return new Response("Invalid signature", { status: 400 });
        const raw = await request.clone().json().catch(() => null) as { id?: string } | null;
        if (!raw?.id) return new Response("Invalid event", { status: 400 });
        const environment = await getActiveEnvironment();
        const provider = createPaypalProvider(environment);
        let parsed;
        try { parsed = await provider.parseWebhook(request); }
        catch (error) { console.error("[paypal:webhook] verification failed", error); return new Response("Verification failed", { status: 400 }); }
        if (parsed.kind === "ignore") {
          return new Response("ok");
        }

        const db = adminDb();

        if (parsed.kind === "subscription_payment" || parsed.kind === "subscription_status") {
          const eventId = `paypal:sub:${parsed.eventId}`;
          const { error: dupe } = await db.from("payment_events").insert({
            event_type: parsed.kind === "subscription_payment" ? "paypal_subscription_payment" : "paypal_subscription_status",
            event_id: eventId,
            event_payload: parsed as unknown as Record<string, unknown>,
            signature_verified: true,
          });
          if (dupe) {
            if (dupe.code === "23505" || dupe.message.includes("duplicate")) {
              const { data: existing } = await db.from("payment_events").select("processed_at").eq("event_id", eventId).single();
              if (existing?.processed_at) return new Response("ok");
            } else {
              console.error("[paypal:webhook]", dupe.message);
              return new Response("error", { status: 500 });
            }
          }
          const subs = await import("@/lib/subscriptions.server");
          if (parsed.kind === "subscription_payment") await subs.applySubscriptionPayment(parsed);
          else await subs.applySubscriptionStatus(parsed);
          await db.from("payment_events").update({ processed_at: new Date().toISOString() }).eq("event_id", eventId);
          return new Response("ok");
        }

        // Deduplicate verified provider event IDs; unprocessed events may resume.
        const eventId = `paypal:${environment}:${raw.id}`;

        const { error: dedupeError } = await db.from("payment_events").insert({
          event_type: parsed.kind === "payment" ? "paypal_payment" : "paypal_refund",
          event_id: eventId,
          event_payload: parsed as unknown as Record<string, unknown>,
          signature_verified: true,
        });
        if (dedupeError) {
          if (dedupeError.code === "23505" || dedupeError.message.includes("duplicate")) {
            const { data: existing } = await db.from("payment_events").select("processed_at").eq("event_id", eventId).single();
            if (existing?.processed_at) return new Response("ok");
            // An earlier delivery failed after insertion. Resume its atomic recording.
          } else {
            console.error("[paypal:webhook]", dedupeError.message);
            return new Response("error", { status: 500 });
          }
        }


        const { applyPaymentStatus, applyRefundStatus } = await import("@/lib/invoicing.server");

        if (parsed.kind === "payment") {
          const result = await applyPaymentStatus({
            providerPaymentId: parsed.providerPaymentId,
            status: parsed.status,
            amountCents: parsed.amountCents,
            currency: parsed.currency,
            processorTransactionId: parsed.processorTransactionId ?? null,
          });

          if (!result.applied) return new Response("Payment not matched yet", { status: 503 });
          await db
            .from("payment_events")
            .update({ processed_at: new Date().toISOString(), ...(result.applied ? { invoice_payment_id: result.invoicePaymentId } : {}) })
            .eq("event_id", eventId);
        } else {
          await applyRefundStatus({
            refundId: parsed.refundId,
            status: parsed.status,
            amountCents: parsed.amountCents,
            processorRefundId: parsed.processorRefundId ?? null,
          });

          await db.from("payment_events").update({ processed_at: new Date().toISOString() }).eq("event_id", eventId);
        }

        return new Response("ok");
      },
    },
  },
});
