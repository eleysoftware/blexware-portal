# BLEXware — Website, Revenue Command Center & Service Sales Platform
## Updated Technical and Implementation Specification

**Project objective:** Evolve the existing BLEXware website into a service-sales platform that can generate revenue, manage prospective customers, accept payments, track projects, and give the administrator a live view of sales and collections.

**Development platform:** Lovable  
**Payment processor:** PayPal  
**Existing website:** https://www.blexware.com  
**Implementation approach:** Extend the existing application. Preserve working functionality and avoid unnecessary rebuilding.

---

# 1. Core Implementation Principles

The development must follow these principles:

1. Preserve the existing website, administrator quote system, project section, and PayPal payment functionality.
2. Reuse existing customer, quote, project, payment, authentication, and administrative structures wherever practical.
3. Introduce new functionality through additive changes rather than replacing existing systems.
4. Support both guest checkout and customer accounts.
5. Allow service-specific payment arrangements, including full payment and deposits.
6. Provide an administrator-facing Revenue Command Center.
7. Ensure all financial transactions are recorded and reconciled reliably.
8. Keep payment credentials and sensitive operations server-side.
9. Build for maintainability and future expansion.

**Critical discovery requirement:** Before implementation, inspect the actual repository, database schema, authentication, existing PayPal integration, and hosting configuration. Do not assume that the proposed architecture or table names match the existing application.

# 2. Website Structure and Navigation

Expand the public website with the following navigation:

- Home
- Services
- Packages & Pricing
- How It Works
- Projects
- About
- Contact
- Get Started

The existing Projects section must remain functional and retain its current content and administrative management capabilities.

## Homepage

The homepage should communicate:

- What BLEXware does.
- The business problems it solves.
- The services available.
- Featured packages.
- Relevant completed projects.
- A clear call to action to start a project or request a quote.

Primary calls to action:
- Explore Services
- View Packages
- Request a Quote
- Get Started

# 3. Services and Packages

Create a service catalog that allows administrators to manage service offerings, descriptions, pricing, availability, and payment terms.

Suggested initial offerings:

| Service | Suggested price |
|---|---:|
| Website & Digital Presence | $1,500 |
| Lead Conversion System | $3,500 |
| Business Systems & Automation | $7,500 |
| Technology Consulting | $750 |
| Short-Term Rental Operations Setup | Starting at $1,500 |

These are proposed starting prices and must remain editable by the administrator.

Each offering should support:

- Name and description.
- Service category.
- Features and deliverables.
- Base price.
- Optional starting-at pricing.
- Active/inactive status.
- Featured status.
- Display order.
- Estimated delivery timeframe.
- Payment terms.
- Deposit requirements.
- Custom quote requirement.
- Optional add-ons.

## Package Payment Configuration

Each service offering must support configurable payment arrangements:

1. Full payment.
2. Deposit plus remaining balance.
3. Administrator-defined payment terms.

The administrator should be able to determine which payment options are available for each package.

The customer must see the amount due immediately and understand any remaining balance before completing checkout.

# 4. Customer Accounts and Guest Checkout

**Approved recommendation: Support both existing customer accounts and guest checkout.**

Customers should not be required to create an account before purchasing.

### Existing customers

- Sign in using the existing authentication system.
- View their orders and payment history.
- Access relevant project information.
- Continue working with their existing customer record.

### Guest customers

- Complete checkout without creating an account.
- Provide the necessary contact and billing information.
- Receive order and payment confirmation.
- Have a customer record created or associated with the purchase.

### Customer record matching

- Check for an existing customer using the customer's email address.
- Associate the purchase with the existing customer when appropriate.
- Avoid duplicate customer records.
- Do not expose another customer's orders or information.

# 5. Checkout and Order Management

Create a unified checkout process that supports purchasing services and packages.

### Checkout workflow

1. Customer selects a service or package.
2. Customer chooses an available payment arrangement.
3. Customer enters or confirms contact information.
4. System creates an order and associated payment obligation.
5. Customer is directed through PayPal checkout.
6. PayPal confirms the transaction.
7. The system records the payment.
8. Customer receives confirmation.
9. The appropriate project-creation or activation process is initiated.

### Order records

Each order should include:

- Order number.
- Customer.
- Selected service.
- Service and price snapshot.
- Order date.
- Total amount.
- Amount paid.
- Remaining balance.
- Payment status.
- Order status.
- Associated quote, if applicable.
- Associated project, if applicable.

Historical orders must retain their original prices and descriptions even if the service catalog changes later.

# 6. PayPal Integration

**Preserve the existing PayPal integration wherever possible. Extend it rather than replacing it without a demonstrated need.**

The integration should support:

- Full payments.
- Deposit payments.
- Remaining balance payments.
- Payment confirmation.
- Refunds.
- Payment history.
- Transaction reconciliation.
- Webhook processing.

### Recommended integration architecture

Use server-side payment operations, such as Supabase Edge Functions if Supabase is the application's existing backend.

Potential functions:

- `paypal-create-order`
- `paypal-capture-order`
- `paypal-webhook`
- `paypal-create-refund`
- `admin-record-payment`

Use PayPal Orders API v2 for order creation and capture.

### Security requirements

- Never expose PayPal client secrets in frontend code.
- Never expose Supabase service-role credentials.
- Calculate payment amounts on the server using trusted database records.
- Verify PayPal webhook signatures.
- Record and deduplicate webhook event IDs.
- Handle retries and duplicate notifications safely.
- Maintain a transaction history for every payment.

### Payment statuses

Support at least:

- Pending
- Approved
- Captured
- Failed
- Refunded
- Partially Refunded
- Reversed

A customer clicking the checkout button or returning from PayPal is not sufficient proof of payment. Only verified payment confirmation should update financial records.

# 7. Project Creation and Activation

**Approved recommendation: Activate or create the project after the required deposit has been successfully captured, subject to existing project-creation rules.**

### Requirements

- A successful required deposit triggers the existing project-creation or activation workflow.
- Link the order, customer, payment, and project records.
- Reuse the existing project creation process.
- Do not create duplicate projects when PayPal sends repeated notifications.
- Maintain the original accepted quote and scope when an order originates from an accepted quote.
- Allow administrator intervention when manual approval is required.

### Payment success but project creation failure

If payment is successfully captured but project creation fails:

- Preserve the payment record.
- Preserve the order.
- Flag the issue in the administrator dashboard.
- Provide an action to retry or resolve project creation.
- Never charge the customer again just because project creation failed.

Project activation must not be confused with quote acceptance or payment authorization.

# 8. Existing Quote System Integration

The existing administrator quote system must remain intact.

Enhancements should allow:

- An administrator to create and send quotes.
- A customer to review and accept a quote.
- An accepted quote to generate an order and payment obligation.
- The order to retain the accepted scope and pricing.
- The payment to be processed through the existing PayPal integration.
- The resulting project to be linked to the quote and order.

Do not introduce a second quote system or duplicate quote records.

# 9. Revenue Command Center

Create a centralized administrator dashboard that provides a live view of sales, revenue, prospects, and business activity.

### Dashboard metrics

Display:

- Gross payments captured.
- Completed refunds.
- Net collections.
- Outstanding receivables.
- Open sales pipeline.
- Weighted pipeline value.
- Number of active orders.
- Number of active projects.
- Average deal size.
- Sales conversion rate.
- Campaign revenue progress.

**Financial definitions:**

- Gross captured: Successfully captured payments.
- Refunds: Completed refunds and applicable reversals.
- Net collections: Gross captured less completed refunds and reversals.
- Outstanding receivables: Amounts contractually due but not yet collected.
- Pipeline: Potential sales, not collected revenue.

Do not count quotes, unpaid invoices, pending payments, or pipeline opportunities as cash collected.

### Dashboard sections

**Revenue Overview**
- Revenue metrics.
- Collection trends.
- Recent transactions.
- Outstanding balances.

**Sales Pipeline**
- New prospects.
- Contacted prospects.
- Qualified opportunities.
- Proposals sent.
- Negotiations.
- Won opportunities.
- Lost opportunities.

**Orders and Projects**
- Recent orders.
- Payment statuses.
- Projects awaiting activation.
- Active projects.
- Exceptions requiring attention.

**Quick Actions**
- Add prospect.
- Record interaction.
- Create quote.
- Create order.
- Record payment.
- View outstanding balances.

# 10. Customer Relationship Management (CRM)

Create a lightweight CRM for managing prospective and existing customers.

### Prospect information

- Name.
- Business name.
- Email.
- Phone.
- Website.

---

# 11. Phase 0 — Discovery findings (repository audit, Dec 2026)

Verified in the actual codebase before building, per section 1:

| Spec concept | Existing implementation (reuse, do not duplicate) |
|---|---|
| Customers | `quotes.contact_email` (+ `secondary_emails`) and Supabase Auth users; matched by email via `viewer_email()` / `viewer_can_access_quote()` |
| Quotes / proposals / SOW | `quotes`, `proposals`, `estimates`, `agreements` — the only quote system |
| Projects | A quote moving through `signed → invoicing → completed`, with `project_milestones` lanes |
| Payment obligations | `invoices` (+ `invoice_payments`, `refunds`, `payment_events`) |
| PayPal | `src/lib/payments/paypal.provider.server.ts` (Orders v2, captures, refunds, webhook signature verification) behind `src/lib/payments/service.server.ts`; webhook `/api/public/paypal/webhook` deduplicates on `payment_events.event_id` |
| Admin / auth | Supabase Auth, `user_roles` + `has_role()`; admin pages under `/_authenticated/admin` |
| Server operations | TanStack server functions (`*.functions.ts`), not Supabase Edge Functions; the spec's function names map to server functions/routes |
| Credentials | `provider_credentials` table with env fallback |

Consequences for later phases: an "order" will create (or link) a `quotes` row and normal `invoices` (deposit invoice + scheduled balance invoice), so payment, reminders, receipts, refunds and the portal keep working on one path. No second payment pipeline.

# 12. Phased delivery

| Phase | Scope | Status |
|---|---|---|
| 0 | Discovery, this audit, test strategy | Done |
| 1 | Service catalog (`service_packages`), admin catalog editor, Packages & Pricing, How It Works, Get Started, navigation, homepage featured packages | Done |
| 2 | Checkout (guest + signed-in), email matching, payment option choice, PayPal order create/capture through the existing provider | Done |
| 3 | Orders with price snapshots, deposit-triggered project activation, idempotent webhooks, failed-activation exception queue | Done; external PayPal sandbox transaction acceptance remains unverified |
| 4 | Revenue Command Center metrics + lightweight CRM | Done |

# 13. Testing requirements

All tests run with Playwright (`bun run test:unit`, `test:integration`, `test:e2e`). Every phase ships tests at all three levels before it is called complete. Expected values come from this specification, not from the code.

## Unit (pure logic, no network) — `tests/unit/`
- Phase 1 (`packages.spec.ts`): full payment = price now / $0 later; 50% deposit on $1,500 = $750 + $750; fixed deposit capped at price; cent rounding; unavailable option refused; custom-quote packages never payable online; add-on parsing; validation (deposit ≤ 100%, ≥ 1 payment option).
- Phase 2: checkout amount always recomputed server-side from the stored package; email normalisation/matching rules.
- Phase 3: order snapshot is immutable against later catalog edits; balance = total − captured; payment status transitions (pending → approved → captured / failed / refunded / partially refunded / reversed); duplicate webhook event is a no-op.
- Phase 4: financial definitions — gross captured, refunds, net collections, receivables, pipeline, weighted pipeline, conversion rate; quotes/unpaid invoices/pending payments never counted as collected.

## Integration (real database + server, no browser UI flow) — `tests/integration/`
- Phase 1 (`packages.spec.ts`): visitors read active packages only; hidden packages invisible; visitors cannot insert/update; `/packages` renders database prices.
- Phase 2: creating a PayPal order with a tampered amount is rejected; guest checkout links to an existing customer by email without exposing their data.
- Phase 3: signed webhook capture marks the invoice paid and activates the project exactly once under repeated delivery; unsigned webhook rejected; capture-then-activation-failure leaves payment recorded and an exception flagged.
- Phase 4: dashboard totals match seeded payments/refunds; non-admins are refused.

## End-to-end (browser, real user flows) — `tests/e2e/`
- Phase 1 (`packages.spec.ts`): visitor reaches Packages from the menu and sees "due now"; Get Started page; admin creates a package, sees the deposit preview, it appears publicly, hiding it removes it.
- Phase 2 (`checkout.spec.ts`): guest picks a package, checks out with a deposit and lands on the existing pay page with the server-set $750; DB holds a $750 sent invoice and a $750 draft balance. Signed-in customers match by email into their portal.
- Phase 3: deposit capture activates the project in the portal; admin pays the balance invoice path; refund appears in history.
- Phase 4: admin opens the Revenue Command Center, adds a prospect, moves it through the pipeline, records an interaction.
- Regression (every phase): existing `quote-to-payment.spec.ts` and `collaborators.spec.ts` must still pass.


# 14. Phase 3 implementation and acceptance

- New package checkouts atomically create `orders`, a normal `quotes` project, and normal deposit/balance invoices. Older projects and accepted quotes are not rewritten or backfilled.
- The immutable snapshot includes the catalog scope, descriptions, prices, payment arrangement and required initial payment. Catalog edits never change historical orders.
- Verified capture recording uses row-locked transactions. Concurrent capture replays cannot credit twice. Pay-full-project captures settle subsequent installments using the existing invoice model.
- Capturing the required initial payment starts one kickoff milestone in the existing project. It does not declare delivery complete or bypass primary-contact sign-off.
- Kickoff is a separate transaction. Failure preserves payment, flags the order in Package orders, and provides administrator-only Retry kickoff. Archived/completed projects require review before kickoff.
- `orders.amount_paid_cents` reflects invoice collections after refunds/reversals; remaining balance is original total minus collections. Refunds and reversals are idempotent. Existing payment history and refund controls remain in the project invoice screen.
- PayPal signatures are mandatory. Orders v2 captures resolve `supplementary_data.related_ids.order_id`; verified event IDs are deduplicated. Unprocessed failed events may resume.
- Admin team home links to Package orders, listing the 100 latest orders and activation exceptions. Customers see kickoff through the existing portal Milestones tab.

## Mandatory payment-test safety

All payment tests use PayPal sandbox only, never live settings or funds. Do not switch the business's saved live payment configuration to run a test. Use synthetic sandbox payment/refund records and intercepted sandbox-only provider calls for automated checks. Real external sandbox create/approve/capture/refund requires a separately isolated sandbox environment and must never fall back to live credentials.

## Checks completed

- Unit: deposit threshold, balance calculation, sandbox safety guard; intercepted sandbox signature success/failure, missing signatures, and Orders v2 capture mapping.
- Integration: concurrent capture and kickoff replays; catalog edits preserve snapshots; immutable original amounts; capture survives activation failure; retry; partial refund replay; stale capture after refund; full-project settlement; second invoice balance payment; reversal replay; unsigned notification rejected.
- Browser e2e: administrator views captured amount and activation issue, retries kickoff; client sees one kickoff milestone; refunded order shows correct paid/balance amounts; client cannot read admin queue.
- No real PayPal transaction or actual PayPal-signed webhook delivery was performed. Existing quote-to-payment and collaborator full browser regressions were not rerun in this phase; all existing unit tests were rerun.

# 15. Phase 4 implementation

- `public.prospects` (stage new → contacted → qualified → proposal_sent → negotiation → won/lost, estimated value, win probability) and `public.prospect_interactions` (call/email/meeting/note); admin-only RLS.
- Metric definitions live in `src/lib/revenue.ts` (`computeRevenueMetrics`): gross = succeeded captures (incl. later refunded/disputed); refunds = succeeded refunds + disputed (reversed) captures; net = gross − refunds; receivables = unpaid part of sent/viewed/partially_paid/overdue/scheduled invoices (drafts such as future package balances are excluded); pipeline = open-stage prospect values; weighted = value × probability; conversion = won ÷ (won + lost); average deal = won prospects + active package orders.
- Projects marked as test data are excluded from the dashboard.
- Campaign revenue progress: goal stored in `app_settings` key `revenue_goal` (target, start, end); progress = net collections inside the window.
