import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { FileText, Package } from "lucide-react";

import { PackageCard } from "@/components/PackageCard";
import { PageHero } from "@/components/PageHero";
import { Section, SectionHeading } from "@/components/Section";
import { Button } from "@/components/ui/button";
import { publicPackagesQuery } from "@/lib/packages-query";
import { breadcrumbLd, pageSeo } from "@/lib/seo";

const title = "Get Started with BLEXware — Choose a Package or Request a Quote";
const description =
  "Start your project today: choose a ready-made package with clear pricing, or request a free custom quote for anything bigger.";

export const Route = createFileRoute("/get-started")({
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
      ...pageSeo("/get-started").meta,
    ],
    links: pageSeo("/get-started").links,
    scripts: [breadcrumbLd([{ name: "Home", path: "/" }, { name: "Get Started", path: "/get-started" }])],
  }),
  component: GetStartedPage,
  errorComponent: () => (
    <Section>
      <p className="text-center text-slate">
        Packages couldn't load right now. <Link to="/free-quote" className="text-primary underline">Request a quote instead</Link>.
      </p>
    </Section>
  ),
  notFoundComponent: () => <Section><p className="text-center">Not found.</p></Section>,
});

function GetStartedPage() {
  const { data: packages } = useSuspenseQuery(publicPackagesQuery);
  const featured = packages.filter((p) => p.featured);
  return (
    <>
      <PageHero
        eyebrow="Get Started"
        title="Two ways to start your project"
        description="Pick a package with a clear price, or tell us about your project and we'll put together a custom quote."
      />
      <Section tone="surface">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-background p-7 shadow-card">
            <Package className="size-7 text-primary" aria-hidden="true" />
            <h2 className="mt-4 text-2xl">Choose a package</h2>
            <p className="mt-2 text-sm text-slate">Fixed scope, clear price, and the option to start with a deposit.</p>
            <Button asChild className="mt-6 shadow-cta">
              <Link to="/packages">View packages</Link>
            </Button>
          </div>
          <div className="rounded-xl border border-border bg-background p-7 shadow-card">
            <FileText className="size-7 text-primary" aria-hidden="true" />
            <h2 className="mt-4 text-2xl">Request a custom quote</h2>
            <p className="mt-2 text-sm text-slate">For bigger or unusual projects. Free, and we reply within one business day.</p>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/free-quote">Request a Quote</Link>
            </Button>
          </div>
        </div>
      </Section>
      {featured.length > 0 ? (
        <Section tone="dark">
          <SectionHeading eyebrow="Popular" title="Most-requested packages" />
          <div className="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {featured.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} compact />
            ))}
          </div>
        </Section>
      ) : null}
    </>
  );
}
