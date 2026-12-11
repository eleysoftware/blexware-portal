import { createFileRoute, Link } from "@tanstack/react-router";

import { CreateTeamMemberCard } from "@/components/CreateTeamMemberCard";
import { PageHero } from "@/components/PageHero";
import { Section } from "@/components/Section";
import { HostingSubscriptionsCard } from "@/components/admin/HostingSubscriptionsCard";
import { PaymentEnvironmentCard } from "@/components/admin/PaymentEnvironmentCard";
import { PaymentMethodSettingsCard } from "@/components/admin/PaymentMethodSettingsCard";
import { ProviderCredentialsCard } from "@/components/admin/ProviderCredentialsCard";

const tabs = [
  { value: "payments", label: "Payments" },
  { value: "hosting", label: "Hosting" },
  { value: "integrations", label: "Integrations" },
  { value: "team", label: "Team" },
] as const;
type Tab = (typeof tabs)[number]["value"];

export const Route = createFileRoute("/_authenticated/admin/settings")({
  validateSearch: (search: Record<string, unknown>): { tab?: string } =>
    typeof search["tab"] === "string" ? { tab: search["tab"] } : {},
  head: () => ({
    meta: [
      { title: "Settings — BLEXware team" },
      { name: "description", content: "Payment, hosting, integration and team settings." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Settings — BLEXware" },
      { property: "og:description", content: "Team portal settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const search = Route.useSearch();
  const tab: Tab = tabs.some((t) => t.value === search.tab) ? (search.tab as Tab) : "payments";
  return (
    <>
      <PageHero
        eyebrow="Team portal"
        title="Settings"
        description="Payment mode and methods, hosting renewals, service connections and team accounts."
      />
      <Section tone="surface">
        <div role="tablist" aria-label="Settings sections" className="flex flex-wrap gap-2 border-b border-border pb-3">
          {tabs.map((t) => (
            <Link
              key={t.value}
              to="/admin/settings"
              search={{ tab: t.value }}
              role="tab"
              aria-selected={tab === t.value}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                tab === t.value ? "bg-accent font-medium text-accent-foreground" : "text-slate hover:bg-background"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <div role="tabpanel" className="[&>*:first-child]:mt-6">
          {tab === "payments" ? (
            <>
              <PaymentEnvironmentCard />
              <PaymentMethodSettingsCard />
            </>
          ) : tab === "hosting" ? (
            <HostingSubscriptionsCard />
          ) : tab === "integrations" ? (
            <ProviderCredentialsCard />
          ) : (
            <CreateTeamMemberCard />
          )}
        </div>
      </Section>
    </>
  );
}
