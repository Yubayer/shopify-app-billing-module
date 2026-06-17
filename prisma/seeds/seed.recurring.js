/**
 * ─── Seed: Recurring Plans ────────────────────────────────────────────────────
 *
 * Populates BillingPlan table with RECURRING type plans.
 * Includes both EVERY_30_DAYS and ANNUAL intervals.
 *
 * Run:
 *   npx prisma db seed -- --seed recurring
 *   OR directly:
 *   node prisma/seeds/seed.recurring.js
 *
 * Price is always stored in USD cents.
 *   e.g. $29.00/month → price: 2900
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** @type {import("../../app/modules/billing/config/billing.config.js").PlanDefinition[]} */
const RECURRING_PLANS = [
  // ── FREE (baseline — required for guard bypass) ────────────────────────────
  {
    id: "free",
    name: "Free",
    type: "free",
    interval: "EVERY_30_DAYS",
    price: 0,
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "Get started at no cost. Perfect for small stores just getting started.",
    billingNote: "Free forever · No credit card required",
    features: [
      { label: "Up to 50 orders/month", included: true },
      { label: "Basic analytics dashboard", included: true },
      { label: "Email support (48h response)", included: true },
      { label: "1 staff account", included: true },
      { label: "Advanced analytics", included: false },
      { label: "Priority support", included: false },
      { label: "API access", included: false },
      { label: "Custom integrations", included: false },
    ],
  },

  // ── STARTER — Monthly ─────────────────────────────────────────────────────
  {
    id: "starter",
    name: "Starter",
    type: "recurring",
    interval: "EVERY_30_DAYS",
    price: 990, // $9.90/month
    trialDays: 7,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description:
      "Essential features for new and growing stores. Includes a 7-day free trial.",
    billingNote: "Billed monthly · 7-day free trial · Cancel anytime",
    features: [
      { label: "Up to 500 orders/month", included: true },
      { label: "Basic analytics dashboard", included: true },
      { label: "Email support (24h response)", included: true },
      { label: "3 staff accounts", included: true },
      { label: "CSV export", included: true },
      { label: "Advanced analytics", included: false },
      { label: "Priority support", included: false },
      { label: "API access", included: false },
    ],
  },

  // ── PRO — Monthly (recommended) ───────────────────────────────────────────
  {
    id: "pro",
    name: "Pro",
    type: "recurring",
    interval: "EVERY_30_DAYS",
    price: 2900, // $29.00/month
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: true,
    description:
      "Everything you need to scale. Full analytics, priority support, and unlimited orders. Most popular choice for growing merchants.",
    billingNote: "Billed monthly · 14-day free trial · Cancel anytime",
    features: [
      { label: "Unlimited orders/month", included: true },
      { label: "Advanced analytics + reports", included: true },
      { label: "Priority support (4h response)", included: true },
      { label: "10 staff accounts", included: true },
      { label: "API access (10k req/day)", included: true },
      { label: "CSV + JSON export", included: true },
      { label: "Webhook integrations", included: true },
      { label: "Dedicated account manager", included: false },
    ],
  },

  // ── BUSINESS — Monthly ────────────────────────────────────────────────────
  {
    id: "business",
    name: "Business",
    type: "recurring",
    interval: "EVERY_30_DAYS",
    price: 7900, // $79.00/month
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description:
      "For high-volume stores and agencies. Unlimited everything, dedicated support, and full API access.",
    billingNote: "Billed monthly · 14-day free trial · Cancel anytime",
    features: [
      { label: "Unlimited orders/month", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Priority support (1h response)", included: true },
      { label: "Unlimited staff accounts", included: true },
      { label: "API access (100k req/day)", included: true },
      { label: "Dedicated account manager", included: true },
      { label: "Custom integrations", included: true },
      { label: "White-label reports", included: true },
    ],
  },

  // ── STARTER — Annual (save ~15%) ──────────────────────────────────────────
  {
    id: "starter-annual",
    name: "Starter Annual",
    type: "recurring",
    interval: "ANNUAL",
    price: 9900, // $99.00/year (~$8.25/mo — 17% savings vs monthly)
    trialDays: 7,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description:
      "Starter plan billed annually — save 17% compared to monthly billing.",
    billingNote: "Billed annually ($99/yr) · Save 17% · 7-day free trial",
    features: [
      { label: "Up to 500 orders/month", included: true },
      { label: "Basic analytics dashboard", included: true },
      { label: "Email support (24h response)", included: true },
      { label: "3 staff accounts", included: true },
      { label: "CSV export", included: true },
      { label: "17% savings vs monthly", included: true },
      { label: "Advanced analytics", included: false },
      { label: "API access", included: false },
    ],
  },

  // ── PRO — Annual (save ~20%) ──────────────────────────────────────────────
  {
    id: "pro-annual",
    name: "Pro Annual",
    type: "recurring",
    interval: "ANNUAL",
    price: 27900, // $279.00/year (~$23.25/mo — 20% savings vs monthly)
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description:
      "Pro plan billed annually — save 20% compared to monthly billing. Best value for committed merchants.",
    billingNote: "Billed annually ($279/yr) · Save 20% · 14-day free trial",
    features: [
      { label: "Unlimited orders/month", included: true },
      { label: "Advanced analytics + reports", included: true },
      { label: "Priority support (4h response)", included: true },
      { label: "10 staff accounts", included: true },
      { label: "API access (10k req/day)", included: true },
      { label: "CSV + JSON export", included: true },
      { label: "Webhook integrations", included: true },
      { label: "20% savings vs monthly", included: true },
    ],
  },

  // ── BUSINESS — Annual (save ~20%) ─────────────────────────────────────────
  {
    id: "business-annual",
    name: "Business Annual",
    type: "recurring",
    interval: "ANNUAL",
    price: 75900, // $759.00/year (~$63.25/mo — 20% savings vs monthly)
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description:
      "Business plan billed annually — save 20%. For high-volume stores committed to long-term growth.",
    billingNote: "Billed annually ($759/yr) · Save 20% · 14-day free trial",
    features: [
      { label: "Unlimited orders/month", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Priority support (1h response)", included: true },
      { label: "Unlimited staff accounts", included: true },
      { label: "API access (100k req/day)", included: true },
      { label: "Dedicated account manager", included: true },
      { label: "Custom integrations", included: true },
      { label: "20% savings vs monthly", included: true },
    ],
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatPrice(plan) {
  if (plan.price === 0) return "Free";
  const dollars = (plan.price / 100).toFixed(2);
  return plan.interval === "ANNUAL"
    ? `$${dollars}/yr`
    : `$${dollars}/mo`;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🌱  Seeding RECURRING plans...\n");

  for (const [index, plan] of RECURRING_PLANS.entries()) {
    const data = {
      name: plan.name,
      interval: plan.interval,
      price: plan.price,
      currency: "USD",
      trialDays: plan.trialDays ?? 0,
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

    const typeLabel = plan.type === "free" ? "🆓 Free    " : "🔄 Recurring";
    const intervalLabel = plan.interval === "ANNUAL" ? "[annual ]" : "[monthly]";
    console.log(
      `  ✓  ${typeLabel}  ${intervalLabel}  [${plan.id.padEnd(16)}]  ${plan.name.padEnd(18)}  ${formatPrice(plan)}${plan.trialDays ? `  (${plan.trialDays}-day trial)` : ""}`
    );
  }

  // Deactivate any recurring plans NOT in this seed
  const seedIds = RECURRING_PLANS.map((p) => p.id);
  const stale = await prisma.billingPlan.updateMany({
    where: {
      id: { notIn: seedIds },
      isActive: true,
      metadata: {
        path: ["type"],
        string_in: ["free", "recurring"],
      },
    },
    data: { isActive: false },
  });
  if (stale.count > 0) {
    console.log(`\n  ⚠️   Deactivated ${stale.count} stale recurring plan(s)`);
  }

  const total = await prisma.billingPlan.count({
    where: { isActive: true, metadata: { path: ["type"], string_in: ["free", "recurring"] } },
  });
  console.log(`\n✅  Done — ${total} active recurring/free plan(s) in database.\n`);
}

main()
  .catch((err) => {
    console.error("\n❌  Seed failed:\n", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
