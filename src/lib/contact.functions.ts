import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CONTACT_EMAIL } from "@/content/site";
import { contactSchema } from "@/lib/contact-schema";
import { guarded } from "@/lib/errors";

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  company: string | null;
  message: string;
  notification_sent: boolean;
  created_at: string;
}

/** Public: saves the message first, then emails the team. A failed email never loses the message. */
export const submitContact = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => contactSchema.parse(d))
  .handler(
    guarded("submitContact", "sending your message", async ({ data }) => {
      const { adminDb } = await import("@/lib/blex.server");
      const db = adminDb();
      const company = data.company ? data.company : null;

      const { data: row, error } = await db
        .from("contact_submissions")
        .insert({ name: data.name, email: data.email, company, message: data.message })
        .select("id")
        .single();
      if (error || !row) {
        console.error("[submitContact]", error?.message);
        throw new Error(`We could not send your message. Please email ${CONTACT_EMAIL} instead.`);
      }

      const { sendEmail, renderEmail } = await import("@/lib/email.server");
      const mail = renderEmail({
        heading: `New contact message from ${data.name}`,
        paragraphs: [
          `${data.name} (${data.email})${company ? `, ${company}` : ""} sent a message through the Contact page.`,
          ...data.message.split(/\n{2,}/),
          "Reply to this email to answer them directly.",
        ],
      });
      const result = await sendEmail({
        to: CONTACT_EMAIL,
        toName: "BLEXware",
        subject: `New contact message — ${data.name}`,
        html: mail.html,
        text: mail.text,
        replyTo: data.email,
      });
      if (result.sent) {
        await db.from("contact_submissions").update({ notification_sent: true }).eq("id", row.id);
      } else {
        console.error("[submitContact:email]", result.reason);
      }

      return { ok: true };
    }),
  );

export const listContactSubmissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    guarded("listContactSubmissions", "loading messages", async ({ context }): Promise<ContactSubmission[]> => {
      const { adminDb, requireAdmin } = await import("@/lib/blex.server");
      await requireAdmin(context.supabase, context.userId);
      const { data, error } = await adminDb()
        .from("contact_submissions")
        .select("id, name, email, company, message, notification_sent, created_at")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw new Error(error.message);
      return (data ?? []) as ContactSubmission[];
    }),
  );
