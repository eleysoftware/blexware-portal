import { createFileRoute } from "@tanstack/react-router";

import { CtaBand } from "@/components/CtaBand";
import { PageHero } from "@/components/PageHero";
import { Section, SectionHeading } from "@/components/Section";
import { processSteps } from "@/content/services";
import { breadcrumbLd, pageSeo } from "@/lib/seo";

const title = "Our Software Development Process — How It Works | BLEXware";
const description =
  "Choose a package or request a quote, approve the plan, pay securely, and follow your project in your own client portal from kickoff to launch.";

const buyingSteps = [
  { name: "Choose", description: "Pick a package, or tell us what you need and we'll send a custom quote." },
  { name: "Agree", description: "Review the proposal and scope. Nothing starts until you approve it." },
  { name: "Pay securely", description: "Pay in full or start with a deposit through PayPal. You always see what's due now and later." },
  { name: "Kick off", description: "Your project opens in your client portal with milestones you can follow." },
  { name: "Review & launch", description: "You test the work before it's done, and we launch when you're happy." },
];

export const Route = createFileRoute("/how-it-works")({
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
      ...pageSeo("/how-it-works").meta,
    ],
    links: pageSeo("/how-it-works").links,
    scripts: [breadcrumbLd([{ name: "Home", path: "/" }, { name: "How It Works", path: "/how-it-works" }])],
  }),
  component: HowItWorksPage,
});

function StepList({ steps }: { steps: { name: string; description: string }[] }) {
  return (
    <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {steps.map((step, i) => (
        <li key={step.name} className="rounded-xl border border-border bg-background p-6 shadow-card">
          <span className="inline-flex size-9 items-center justify-center rounded-full bg-accent text-sm font-bold text-primary">
            {i + 1}
          </span>
          <h3 className="mt-4 text-lg">{step.name}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate">{step.description}</p>
        </li>
      ))}
    </ol>
  );
}

function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How It Works"
        title="A clear path from first conversation to launch"
        description="You always know what happens next, what it costs, and who you're working with."
      />
      <Section tone="surface">
        <SectionHeading eyebrow="Working with us" title="Five steps to get started" />
        <StepList steps={buyingSteps} />
      </Section>
      <Section tone="dark">
        <SectionHeading eyebrow="Delivery" title="How we build your project" />
        <StepList steps={processSteps} />
      </Section>
      <CtaBand />
    </>
  );
}
