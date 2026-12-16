# Roadmap

- [x] Add visible client portal sign-in access on the public site.
- [x] Reorganize the admin team portal home.
- [x] Make invoice due and scheduled-send date controls clear and editable.
- [x] Show admins whether each client has activated and used their portal account.
- [x] Send unpaid-invoice email and SMS reminders every three business days after the due date. Email via ZeptoMail; SMS via Textbee.dev with client opt-in fields. Code complete; pending manual migrations 017+018 and end-to-end Textbee confirmation.
- [x] Evaluate notification providers. ZeptoMail keeps email, Textbee.dev handles SMS, Brevo is disconnected (contacts already live in Supabase).
- [x] Add secondary client collaborators to projects, imports, client editing, portal reads and email CC delivery.
- [x] Keep approvals, signatures and completion responses primary-contact-only; allow collaborators to edit milestone details and move UAT items only.
- [x] Move SOW controls above a bounded document preview and keep revision history accessible.

## Website Revenue Command Center (spec: docs/revenue-command-center-spec.md)
- [x] Phase 0: audit existing quote, project, invoice and PayPal systems; add unit/integration/e2e test requirements to the spec.
- [x] Phase 1: service catalog with admin editor, Packages & Pricing, How It Works, Get Started pages, menu and homepage packages.
- [x] Phase 2: checkout (guest + signed-in) through the existing PayPal integration (package → project + invoices → existing pay page).
- [x] Phase 3: immutable orders, atomic capture/refund accounting, deposit-triggered kickoff, admin exception retry; unit/integration/browser e2e checks passed.
- [ ] External PayPal sandbox acceptance (real approval/capture/refund and signed delivery): requires an isolated sandbox runtime; no live settings permitted.
- [x] Phase 4: Revenue Command Center dashboard (/admin/revenue) and lightweight CRM (/admin/prospects); unit/integration/browser checks passed.
- [x] Campaign revenue progress: $20,000 goal, Dec 11–20, 2026.

## Home page hero and motion
- [x] Full-width hero with four approved developer photos rotating every 6 seconds, parallax, scroll-in animations and hover feedback.

## About page delivery discipline
- [x] Update the selected Scrum copy and two team photos; desktop and mobile presentation verified.
