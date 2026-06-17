# Billing Module

A self-contained Shopify billing engine for React Router v7 (JavaScript) apps.
Supports recurring subscriptions, usage-based (metered) billing, one-time
("lifetime") charges, and hybrid (recurring + usage) plans — all backed by
Shopify's Billing API (Admin GraphQL, 2026-04), with trials, plan-level
discounts, merchant-redeemable coupons, grace periods, GDPR webhooks, audit
logging, and a standalone admin dashboard for support staff.

This file is the single source of truth for how the module works and how to
drop it into a different app. Read this before touching the code.

## Contents

- [What's included](#whats-included)
- [Folder structure](#folder-structure)
- [Integration checklist (new app)](#integration-checklist-new-app)
- [Environment variables](#environment-variables)
- [Defining your plans](#defining-your-plans)
- [API reference](#api-reference)
- [Recipes](#recipes)
- [Webhooks](#webhooks)
- [Admin dashboard](#admin-dashboard)
- [Test mode](#test-mode)
- [Known limitations](#known-limitations)
- [Troubleshooting](#troubleshooting)

## What's included

- Plan types: free, recurring (monthly/annual), one-time, usage-based, hybrid
- Trials, including admin-initiated trial extension (`appSubscriptionTrialExtend`)
- Plan-level discounts (forever or limited number of billing cycles) and
  merchant-redeemable coupon codes
- Usage cap warning at 90% (`APP_SUBSCRIPTIONS_APPROACHING_CAPPED_AMOUNT`)
- Usage cap updates with merchant re-approval (`appSubscriptionLineItemUpdate`)
- Grace period handling when a subscription is frozen for payment failure
- One-time charge status sync via both return-URL polling and a webhook
  safety net (`APP_PURCHASES_ONE_TIME_UPDATE`)
- Webhook deduplication and idempotency keys on every Shopify-facing mutation
- GDPR webhooks (customer data request, customer redact, shop redact)
- Immutable audit log for every billing state change
- A standalone admin dashboard (shop-domain authenticated, no
  email/password) for support staff to inspect, cancel, extend trials,
  adjust caps, and manage coupons/discounts across all shops

Not included yet: App Credits (`appCreditCreate`) — this mutation lives on
the **Partner API**, not the Admin API, and requires a Partner API access
token with the "View financials" permission. See
[Known limitations](#known-limitations).

## Folder structure

```
app/modules/billing/
├── README.md                  ← this file
├── index.js                   ← client-safe exports (no Node/Prisma imports)
├── index.server.js            ← server-only exports (loaders, actions, webhooks)
├── shopify.server.js          ← shim: re-exports the host app's Shopify client
├── db.server.js                ← shim: re-exports the host app's Prisma client
├── config/                     ← PLANS catalog, feature flags, env-driven config
├── constants/                  ← status enums, audit event names, retry config
├── errors/                     ← typed BillingError subclasses
├── models/                     ← one file per Prisma model (plan, subscription, …)
├── services/                   ← business logic that calls Shopify's GraphQL API
├── guards/                     ← route-loader access control
├── webhooks/handlers/          ← webhook business logic (no route/auth code)
├── routes/                     ← merchant-facing pages (pricing, return URL, …)
├── dashboard-routes/           ← admin dashboard pages
└── utils/                      ← money, idempotency, retry, webhook dedup

prisma/schema/
├── schema.prisma               ← datasource, generator, Session model
├── billing.prisma              ← all 13 Billing* models — THE file to copy
└── migrations/                 ← MUST be a sibling of schema.prisma (Prisma requirement)
```

Only **two files** reach outside this folder: `shopify.server.js` and
`db.server.js`. Every other file imports exclusively from within
`app/modules/billing/`. That's the whole portability story — when you move
this module to a different app, those are the only two files you touch.

## Integration checklist (new app)

Target: a Shopify app built from the React Router v7 JavaScript template
(`@shopify/shopify-app-react-router`), using Prisma.

1. **Copy the module folder**: `app/modules/billing/` → your app's
   `app/modules/billing/`.
2. **Point the two shims at your app's files**:
   - `app/modules/billing/shopify.server.js` → re-export from your app's
     `../../shopify.server.js` (adjust the relative path if your folder
     depth differs).
   - `app/modules/billing/db.server.js` → re-export from your app's
     `../../db.server.js`.
3. **Merge the Prisma schema**. Multi-file schema is stable since Prisma
   6.7.0 (no preview flag needed):
   - If your app's schema is still a single `prisma/schema.prisma`, move it
     into a `prisma/schema/` folder and add
     `"prisma": { "schema": "./prisma/schema" }` to `package.json`.
   - **Move your `prisma/migrations/` folder too** — Prisma requires the
     `migrations` directory to be at the *same level* as `schema.prisma`,
     so once `schema.prisma` lives in `prisma/schema/`, migrations must be
     at `prisma/schema/migrations/`, not `prisma/migrations/`. Skipping
     this step doesn't error — it silently finds zero migrations, so
     `migrate reset`/`migrate deploy` will look like they succeeded while
     leaving your database empty.
   - Copy `prisma/schema/billing.prisma` from this project as-is into your
     app's `prisma/schema/` folder.
   - Add 3 relation fields to your app's `Session` model:
     ```prisma
     subscriptions  BillingSubscription[]
     oneTimeCharges BillingOneTimeCharge[]
     auditLogs      BillingAuditLog[]
     ```
   - Run `npx prisma migrate dev --name add_billing_module`.
4. **Wire up routes**. Copy the relevant block from this project's
   `app/routes.js` into yours:
   ```js
   import { layout, route } from "@react-router/dev/routes";

   export default [
     // ...your existing routes...
     layout("./modules/billing/routes/index.jsx", [
       route("app/plan-and-pricing", "./modules/billing/routes/billing.jsx"),
       route("app/plan-and-pricing/active", "./modules/billing/routes/active-plan.jsx"),
       route("app/plan-and-pricing/cancel", "./modules/billing/routes/cancel.jsx"),
       route("app/plan-and-pricing/return", "./modules/billing/routes/return.jsx"),
       route("app/plan-and-pricing/one-time/:planId", "./modules/billing/routes/one-time.$planId.jsx"),
       route("app/plan-and-pricing/recurring/:planId", "./modules/billing/routes/recurring.$planId.jsx"),
       route("app/plan-and-pricing/usage/:planId", "./modules/billing/routes/usage.$planId.jsx"),
       route("app/plan-and-pricing/hybrid/:planId", "./modules/billing/routes/hybrid.$planId.jsx"),
     ]),
     layout("./modules/billing/dashboard-routes/index.jsx", [
       route("billing-dashboard", "./modules/billing/dashboard-routes/dashboard.jsx"),
       route("billing-dashboard/discounts", "./modules/billing/dashboard-routes/discounts.jsx"),
       route("billing-dashboard/coupons", "./modules/billing/dashboard-routes/coupons.jsx"),
       route("billing-dashboard/config", "./modules/billing/dashboard-routes/config.jsx"),
       route("billing-dashboard/user-role", "./modules/billing/dashboard-routes/user-role.jsx"),
       route("billing-dashboard/shop-list", "./modules/billing/dashboard-routes/shop-list.jsx"),
       route("billing-dashboard/shop-list/:shop", "./modules/billing/dashboard-routes/shop-list.$shop.jsx"),
     ]),
   ];
   ```
   Want different URL prefixes (e.g. `app/billing` instead of
   `app/plan-and-pricing`)? Edit the first string argument of each `route()`
   call — these are display paths, not internal identifiers.
5. **Copy the webhook route wrapper files** from `app/routes/` into your
   app's `app/routes/`:
   `webhooks.app.subscriptions-update.jsx`,
   `webhooks.app.subscriptions-approaching-cap.jsx`,
   `webhooks.app.purchases-one-time-update.jsx`,
   `webhooks.app.uninstalled.jsx`,
   `webhooks.gdpr.customers-data-request.jsx`,
   `webhooks.gdpr.customers-redact.jsx`,
   `webhooks.gdpr.shop-redact.jsx`.
6. **Register the webhook topics** in your app's `shopify.app.toml` — copy
   the `[[webhooks.subscriptions]]` blocks from this project's
   `shopify.app.toml`.
7. **Set environment variables** — see below.
8. **Define your plans** in `config/billing.config.js` — see
   [Defining your plans](#defining-your-plans).
9. **Seed an admin user** so you can access the dashboard:
   `BILLING_ADMIN_DEFAULT_SHOP=your-store.myshopify.com npx prisma db seed`.

## Environment variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `SHOPIFY_API_KEY` | yes | — | from your app's Partner Dashboard listing |
| `SHOPIFY_API_SECRET` | yes | — | from your app's Partner Dashboard listing |
| `SCOPES` | yes | — | comma-separated access scopes |
| `SHOPIFY_APP_URL` | yes | — | your app's public URL |
| `DATABASE_URL` | yes | — | Postgres connection string |
| `SHOP_CUSTOM_DOMAIN` | no | — | only if you support a custom shop domain |
| `BILLING_TEST_MODE` | no | `NODE_ENV !== "production"` | forces Shopify test charges |
| `BILLING_GRACE_PERIOD_DAYS` | no | `3` | days of access after payment failure |
| `BILLING_ALLOW_FREE_PLAN` | no | `true` | whether a free plan may exist |
| `BILLING_FREE_PLAN_ID` | no | `"free"` | which plan id counts as free |
| `BILLING_ADMIN_DEFAULT_SHOP` | only for seeding | — | first admin dashboard user |

## Defining your plans

Edit the `PLANS` array in `config/billing.config.js`. Each plan needs an
`id`, `type` (`free` / `recurring` / `one_time` / `usage` / `hybrid`),
`interval`, `price` (USD cents), and for usage/hybrid plans, `usageCapped`,
`usageCap` (USD cents), and `usageTerms` (a human-readable string Shopify
shows the merchant on the approval screen). After editing `PLANS`, run the
matching seed script (`prisma/seeds/seed.recurring.js`, `seed.one-time.js`,
`seed.usage.js`, `seed.hybrid.js`, or `seed.js` for all of them) to write
the rows into `BillingPlan`.

## API reference

Import client-safe code (constants, money formatting, plan config) from
`app/modules/billing/index.js`. Import everything else — loaders, actions,
services that call Shopify, webhook handlers — from `index.server.js`.
Every export has a one-line JSDoc comment at its export site in those two
files; read them inline rather than duplicating the list here. The
function names are deliberately literal: `subscribeToPlan`,
`cancelSubscription`, `reportUsage`, `extendTrial`, `updateCappedAmount`,
`requireActiveSubscription`, `hasFeatureAccess`, `validateCoupon`,
`redeemCoupon`, `resolveDiscount`.

## Recipes

**Gate a route behind an active subscription:**
```js
import { requireActiveSubscription } from "../modules/billing/index.server.js";

export async function loader({ request }) {
  const { session } = await authenticate.admin(request);
  await requireActiveSubscription(session); // throws a 302 redirect Response if no access
  // default redirectTo is "/app/plan-and-pricing" (matches the Integration
  // checklist route wiring) — pass { redirectTo: "..." } to override
  // ...rest of loader
}
```

**Conditionally show a feature in the UI:**
```js
import { hasFeatureAccess, FEATURES } from "../modules/billing/index.server.js";

const canUseApi = await hasFeatureAccess(session, FEATURES.API_ACCESS);
```

**Subscribe a merchant to a plan:**
```js
import { subscribeToPlan } from "../modules/billing/index.server.js";

const result = await subscribeToPlan({ admin, session, planId: "pro", couponCode });
if (result.confirmationUrl) return redirect(result.confirmationUrl);
```

**Report usage (usage/hybrid plans only):**
```js
import { reportUsage } from "../modules/billing/index.server.js";

await reportUsage({ admin, session, priceCents: 1, description: "1 order processed" });
```

**Cancel a subscription:**
```js
import { cancelSubscription } from "../modules/billing/index.server.js";

await cancelSubscription({ admin, session, prorate: true }); // immediate + refund
```

**Extend a merchant's trial (admin/support action):**
```js
import { extendTrial } from "../modules/billing/index.server.js";
import { unauthenticated } from "../modules/billing/shopify.server.js";

// Use unauthenticated.admin(shop) outside of a Shopify-embedded request —
// e.g. from the admin dashboard, a cron job, or a support tool.
const { admin } = await unauthenticated.admin(shop);
await extendTrial({ admin, shop, subscriptionId, days: 7 });
```

## Webhooks

| Topic | Handler | Purpose |
|---|---|---|
| `app_subscriptions/update` | `webhooks/handlers/subscriptionUpdate.js` | sync status, capture usage line item id, grace period transitions |
| `app_subscriptions/approaching_capped_amount` | `webhooks/handlers/usageApproachingCap.js` | fires at 90% of usage cap — wire your own notification here |
| `app_purchases_one_time/update` | `webhooks/handlers/oneTimePurchaseUpdate.js` | safety net for one-time charge status sync |
| `app/uninstalled` | `webhooks/handlers/appUninstalled.js` | mark installation inactive, cancel DB subscriptions |
| `customers/data_request`, `customers/redact`, `shop/redact` | `webhooks/handlers/gdpr/*.js` | required for App Store review |

All handlers deduplicate via `X-Shopify-Webhook-Id` before doing any work —
see `utils/webhook.dedup.server.js`.

## Admin dashboard

Mounted at `/billing-dashboard`. Authentication is "fully Shopify" — no
separate email/password: whoever is logged into the Shopify admin session
that the dashboard runs under must have a row in `BillingAdminUser` with
`isActive: true`. Seed the first admin with `BILLING_ADMIN_DEFAULT_SHOP`;
add more from the dashboard's user-role page afterward.

From a shop's detail page (`/billing-dashboard/shop-list/:shop`) you can:
extend the grace period, extend the trial, update the usage cap, and cancel
the subscription (immediate-with-refund or at-period-end). These actions
call Shopify on behalf of the **target** shop using
`unauthenticated.admin(shop)` — not `authenticate.admin(request)`, which
would authenticate as the dashboard's own logged-in shop instead.

## Test mode

`BILLING_TEST_MODE=true` (or any non-production `NODE_ENV`) passes
`test: true` on every Shopify-facing mutation, so Shopify never actually
charges the merchant. Useful for staging environments and demo stores.

## Billing notices (merchant-facing banners)

`models/subscription.server.js` exposes `addSubscriptionNotice(subscriptionId, notice)` and
`dismissSubscriptionNotice(subscriptionId, noticeId)` — a generic, dismissible
banner system stored in `subscription.metadata.notices` (no migration
needed). The `<BillingNotices notices={subscription.notices} />` component
(`components/BillingNotices.jsx`) renders them; it's already wired into
`routes/active-plan.jsx`. Reuse it for any future merchant notification —
it's not tied to one notice type. Currently used for: warning a merchant
that an admin-initiated usage cap change is pending their approval
(`dashboard-routes/shop-list.$shop.jsx`'s "Update Usage Cap" action), with
the pending state cleared and `effectiveUsageCap` (see below) updated
automatically once `webhooks/handlers/subscriptionUpdate.js` sees the
matching `capped_amount` come back confirmed.

**Per-subscription usage caps**: `BillingSubscription.effectiveUsageCap`
(USD cents, nullable) is the cap actually enforced for one subscription —
snapshotted from `plan.usageCap` at subscription creation, and updated by
the cap-approval flow above. Never read `plan.usageCap` directly for
enforcement or display in a subscription's context; it's a shared template
across every merchant on that plan and can legitimately differ from what
Shopify enforces for any one subscription. Always read
`subscription.effectiveUsageCap ?? subscription.plan.usageCap` (the
fallback covers subscriptions created before this field existed). If you
ever find DB and Shopify disagreeing on a cap (Shopify rejecting usage
reports your own pre-check passed), check this field first — it usually
means a subscription predates this column and is still falling back to a
stale plan-level value; backfill it from the Shopify subscription's actual
line item `cappedAmount` rather than trusting `plan.usageCap`.

## Known limitations

- **App Credits are not implemented.** `appCreditCreate` lives on the
  Partner API (not the Admin API your shop session can call), needs a
  Partner API access token with "View financials" permission, and takes a
  numeric `appId`/`shopId` rather than a shop domain. Add this once you
  have that token — see the inline comments in `services/` for where it
  would slot in alongside the other charge-creating services.
- **This module uses the legacy Billing API**, not Shopify App Pricing
  (formerly Managed Pricing), which Shopify made the default for new app
  submissions as of May 2026. The Billing API still works and isn't
  scheduled for removal, but if you're starting a brand-new app rather than
  integrating this module into an existing Billing-API app, evaluate
  Shopify App Pricing first — it moves plan configuration into the Partner
  Dashboard and replaces webhook-based subscription tracking with the
  Partner API's Active Subscription / Historical APIs.
- **USD only.** Shopify's Billing API mutations take amounts in USD and
  convert to the merchant's local currency automatically; this is a
  Shopify platform constraint, not something this module can change.
- **Billing API requires public app distribution.** Custom/private apps
  can't call `appSubscriptionCreate`, `appPurchaseOneTimeCreate`, etc. —
  Shopify returns an access-denied error regardless of granted scopes.
- **GDPR webhook handlers log but don't yet redact.** `webhooks/handlers/gdpr/*.js`
  correctly receive and log every `customers/data_request`, `customers/redact`,
  and `shop/redact` event into `BillingGdprRequest`, but the actual data
  export / deletion logic is commented-out TODOs — this module doesn't
  store customer PII by default, so there's nothing generic to redact, but
  if you add any (or before App Store submission), you must implement the
  real redaction in those three files. Also double-check your
  `shopify.app.toml` has all three registered under `compliance_topics`
  (not the regular `topics` key) — Shopify silently never calls these
  endpoints otherwise, even with the handler files present.

## Troubleshooting

- **"Access denied" on a billing mutation** — your app's distribution in
  the Partner Dashboard must be Public (or Custom-with-billing-enabled);
  this isn't fixable with access scopes.
- **Usage report throws "Usage line item ID not found"** — the
  subscription must be `ACTIVE` and have gone through the
  `app_subscriptions/update` webhook at least once after approval, which is
  what populates `subscription.metadata.usageLineItemId`. Check that the
  webhook topic is registered and reaching your app.
- **Approving-cap or one-time webhooks never arrive in development** — both
  topics are reported as inconsistent in Shopify's test/development mode in
  community reports; verify against a real (non-test) charge if a webhook
  seems to be silently not firing.
