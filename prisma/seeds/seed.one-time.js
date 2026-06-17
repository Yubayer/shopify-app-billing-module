/**
 * ─── Seed: One-Time Plans ─────────────────────────────────────────────────────
 *
 * Populates BillingPlan table with ONE_TIME type plans.
 * These are single purchases — no recurring billing, no subscription.
 * Shopify uses AppPurchaseOneTimeCreate mutation for these.
 *
 * Run:
 *   npx prisma db seed -- --seed one-time
 *   OR directly:
 *   node prisma/seeds/seed.one-time.js
 *
 * Important notes:
 *  - One-time charges create a BillingOneTimeCharge record, NOT a BillingSubscription.
 *  - billing.guard.server.js checks BillingOneTimeCharge for access control.
 *  - interval field is kept as EVERY_30_DAYS for DB compatibility but is not used.
 *  - Price is in USD cents. e.g. $49.00 → price: 4900
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** @type {import("../../app/modules/billing/config/billing.config.js").PlanDefinition[]} */
const ONE_TIME_PLANS = [
  // ── STARTER PACK — One-time ───────────────────────────────────────────────
  {
    id: "one-time-starter",
    name: "Starter Pack",
    type: "one_time",
    interval: "EVERY_30_DAYS", // not used — kept for DB compat
    price: 1900, // $19.00 once
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description:
      "A one-time purchase to unlock essential features forever. Ideal for merchants who prefer not to commit to a subscription.",
    billingNote: "One-time payment of $19 · No subscription · No recurring charges",
    features: [
      { label: "Up to 500 orders/month", included: true },
      { label: "Basic analytics dashboard", included: true },
      { label: "Email support (48h response)", included: true },
      { label: "3 staff accounts", included: true },
      { label: "CSV export", included: true },
      { label: "All future minor updates", included: true },
      { label: "Advanced analytics", included: false },
      { label: "Priority support", included: false },
      { label: "API access", included: false },
      { label: "Custom integrations", included: false },
    ],
  },

  // ── PRO LIFETIME — One-time (most popular) ────────────────────────────────
  {
    id: "lifetime",
    name: "Lifetime Pro",
    type: "one_time",
    interval: "EVERY_30_DAYS",
    price: 4900, // $49.00 once
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: true,
    description:
      "Pay once and get full Pro access forever. All future updates included. The most cost-effective option for long-term use — pays for itself in under 2 months compared to the monthly Pro plan.",
    billingNote: "One-time payment of $49 · No subscription · Includes all future updates",
    features: [
      { label: "Unlimited orders/month", included: true },
      { label: "Advanced analytics + reports", included: true },
      { label: "Priority support (4h response)", included: true },
      { label: "10 staff accounts", included: true },
      { label: "API access (10k req/day)", included: true },
      { label: "CSV + JSON export", included: true },
      { label: "Webhook integrations", included: true },
      { label: "All future Pro updates (forever)", included: true },
    ],
  },

  // ── BUSINESS LIFETIME — One-time ──────────────────────────────────────────
  {
    id: "lifetime-business",
    name: "Lifetime Business",
    type: "one_time",
    interval: "EVERY_30_DAYS",
    price: 14900, // $149.00 once
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description:
      "One-time purchase for unlimited, enterprise-grade access forever. For high-volume stores and agencies who want full features without any recurring costs.",
    billingNote: "One-time payment of $149 · No subscription · All future updates included",
    features: [
      { label: "Unlimited orders/month", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Priority support (1h response)", included: true },
      { label: "Unlimited staff accounts", included: true },
      { label: "API access (100k req/day)", included: true },
      { label: "Dedicated account manager", included: true },
      { label: "Custom integrations", included: true },
      { label: "White-label reports", included: true },
      { label: "All future Business updates (forever)", included: true },
    ],
  },

  // ── AGENCY LICENSE — One-time ─────────────────────────────────────────────
  {
    id: "agency-license",
    name: "Agency License",
    type: "one_time",
    interval: "EVERY_30_DAYS",
    price: 29900, // $299.00 once
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description:
      "Unlimited installs across all your client stores under one payment. Built for Shopify agencies and developers managing multiple merchant accounts.",
    billingNote: "One-time payment of $299 · Unlimited client stores · No recurring charges",
    features: [
      { label: "Unlimited client store installs", included: true },
      { label: "All Business features per store", included: true },
      { label: "Dedicated agency support channel", included: true },
      { label: "Unlimited staff accounts per store", included: true },
      { label: "API access (100k req/day per store)", included: true },
      { label: "White-label ready", included: true },
      { label: "Early access to new features", included: true },
      { label: "All future updates for all stores", included: true },
    ],
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatPrice(plan) {
  return `$${(plan.price / 100).toFixed(2)} once`;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🌱  Seeding ONE-TIME plans...\n");

  for (const [index, plan] of ONE_TIME_PLANS.entries()) {
    const data = {
      name: plan.name,
      interval: plan.interval,
      price: plan.price,
      currency: "USD",
      trialDays: 0,
      usageCapped: false,
      usageCap: null,
      isActive: true,
      sortOrder: index,
      metadata: {
        type: plan.type,
        recommended: plan.recommended ?? false,
        description: plan.description ?? "",
        billingNote: plan.billingNote ?? "",
        usageTerms: null,
        features: plan.features ?? [],
      },
    };

    await prisma.billingPlan.upsert({
      where: { id: plan.id },
      update: data,
      create: { id: plan.id, ...data },
    });

    console.log(
      `  ✓  1️⃣  One-time   [${plan.id.padEnd(18)}]  ${plan.name.padEnd(22)}  ${formatPrice(plan)}${plan.recommended ? "  ★ recommended" : ""}`
    );
  }

  // Deactivate stale one-time plans
  const seedIds = ONE_TIME_PLANS.map((p) => p.id);
  const stale = await prisma.billingPlan.updateMany({
    where: {
      id: { notIn: seedIds },
      isActive: true,
      metadata: {
        path: ["type"],
        equals: "one_time",
      },
    },
    data: { isActive: false },
  });
  if (stale.count > 0) {
    console.log(`\n  ⚠️   Deactivated ${stale.count} stale one-time plan(s)`);
  }

  const total = await prisma.billingPlan.count({
    where: {
      isActive: true,
      metadata: { path: ["type"], equals: "one_time" },
    },
  });
  console.log(`\n✅  Done — ${total} active one-time plan(s) in database.\n`);
}

main()
  .catch((err) => {
    console.error("\n❌  Seed failed:\n", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
