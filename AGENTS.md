<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Provider keys/settings resolve from `public.provider_credentials` (server-only table, loaded per request with a 1-minute cache into the `readEnv` overlay) before env variables — keeps the app host-agnostic while env vars remain a fallback.
- Yearly subscriptions live in `public.subscriptions`; each billing year is a normal invoice linked by `subscription_id`, and renewals run in the nightly cron — keeps payments, reminders and receipts on one path.
- Service packages live in `public.service_packages` (visitors read active rows only; writes go through admin server functions) and are deactivated, never deleted — past orders must keep their details.
- Package purchases (Revenue Command Center phases 2–3) must create/link a normal `quotes` row and `invoices`, reusing the existing PayPal provider and webhook — one payment path. Spec: `docs/revenue-command-center-spec.md`.
- Pricing math lives in `src/lib/packages.ts` (`paymentPlan`, integer cents) and is recomputed on the server; never trust a browser amount.

- Package orders snapshot catalog scope and prices immutably; checkout and package payment accounting use service-role-only transactional RPCs, while kickoff runs separately with row locking — captures survive activation failures and retries cannot duplicate projects.
- Payment tests use synthetic sandbox records or intercepted sandbox-only PayPal requests; never use or switch live payment settings — protects real customers and funds.
- Package order reads/retry actions require server-verified admin role; client project access continues through existing portal/RLS — keeps private order management separate from client collaboration.
- Admin pages share the side menu in `src/routes/_authenticated/admin/route.tsx` (`AdminNav`); configuration cards live on `/admin/settings` tabs, not on the quote queue — keeps daily work separate from setup.
- Revenue metric definitions live only in `src/lib/revenue.ts` and are computed server-side from payment/refund/invoice rows, never from quotes or pipeline — keeps cash figures honest.
- CRM prospects (`public.prospects`, `prospect_interactions`) are admin-only and separate from `quotes`; `quote_id` links a prospect once a real quote exists — no second quote system.
- Scroll-in animation goes through `useReveal` (`src/hooks/use-reveal.ts`, built into `Section`/`CtaBand`, grids opt in with `reveal-stagger`) and stays off on portal, admin, payment and sign-in paths; content must remain visible without JS and under reduced motion — working screens stay still and nothing can get stuck hidden.
