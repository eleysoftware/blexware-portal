import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";

import { CtaBand } from "@/components/CtaBand";
import { PackageCard } from "@/components/PackageCard";
import { PageHero } from "@/components/PageHero";
import { Section, SectionHeading } from "@/components/Section";
import { publicPackagesQuery } from "@/lib/packages-query";
import { breadcrumbLd, pageSeo } from "@/lib/seo";

const title = "Packages & Pricing — Websites, Lead Systems & Automation | BLEXware";
const description =
  "Clear starting prices for websites, lead conversion systems, business automation, consulting and short-term rental setup — pay in full or start with a deposit.";

export const Route = createFileRoute("/packages")({
  loader: ({ context }) => context.queryClient.ensureQueryData(publicPackagesQuery),
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      ...pageSeo("/packages").meta,
    ],
    links: pageSeo("/packages").links,
    scripts: [breadcrumbLd([{ name: "Home", path: "/" }, { name: "Packages & Pricing", path: "/packages" }])],
  }),
  component: PackagesPage,
  errorComponent: () => (
    <Section>
      <p className="text-center text-slate">Packages couldn't load right now. Please refresh, or <Link to="/free-quote" className="text-primary underline">request a quote</Link>.</p>
    </Section>
  ),
  notFoundComponent: () => <Section><p className="text-center">Not found.</p></Section>,
});

function PackagesPage() {
  const { data: packages } = useSuspenseQuery(publicPackagesQuery);
  return (
    <>
      <PageHero
        eyebrow="Packages & Pricing"
        title="Straightforward packages, honest starting prices"
        description="Pick a package and know exactly what's due today and what's due later. Need something different? Every package can become a custom quote."
      />
      <Section tone="surface">
        {packages.length === 0 ? (
          <p className="text-center text-slate">New packages are on the way. In the meantime, request a free quote.</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {packages.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} />
            ))}
          </div>
        )}
      </Section>
      <Section tone="dark">
        <SectionHeading
          eyebrow="Paying"
          title="Pay in full or start with a deposit"
          description="Where a package offers a deposit, you pay the deposit to start and the balance at the milestone shown on the package. Payments are handled securely through PayPal."
        />
      </Section>
      <CtaBand />
    </>
  );
}
