import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { PageHero } from "@/components/PageHero";
import { Section } from "@/components/Section";
import { listContactSubmissions } from "@/lib/contact.functions";

export const Route = createFileRoute("/_authenticated/admin/messages")({
  head: () => ({
    meta: [
      { title: "Messages — BLEXware team" },
      { name: "description", content: "Messages sent through the Contact page." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Messages — BLEXware" },
      { property: "og:description", content: "Messages sent through the Contact page." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MessagesPage,
});

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

function MessagesPage() {
  const list = useServerFn(listContactSubmissions);
  const messages = useQuery({ queryKey: ["contact-submissions"], queryFn: () => list() });

  return (
    <>
      <PageHero
        eyebrow="Team portal"
        title="Messages"
        description="Everything sent through the Contact page, newest first."
      />
      <Section>
        {messages.isPending && <p className="text-slate">Loading messages…</p>}
        {messages.isError && (
          <p role="alert" className="text-destructive">
            {messages.error.message}
          </p>
        )}
        {messages.data?.length === 0 && <p className="text-slate">No messages yet.</p>}
        <ul className="space-y-4">
          {messages.data?.map((item) => (
            <li key={item.id} className="rounded-xl border border-border bg-card p-5 shadow-card">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-base">{item.name}</h2>
                  <p className="truncate text-sm text-slate">
                    <a
                      href={`mailto:${item.email}`}
                      className="text-primary underline underline-offset-2"
                    >
                      {item.email}
                    </a>
                    {item.company ? ` · ${item.company}` : ""}
                  </p>
                </div>
                <time dateTime={item.created_at} className="shrink-0 text-xs text-slate">
                  {dateFormat.format(new Date(item.created_at))}
                </time>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{item.message}</p>
              {!item.notification_sent && (
                <p className="mt-3 text-xs font-medium text-destructive">
                  The notification email for this message did not go out.
                </p>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
