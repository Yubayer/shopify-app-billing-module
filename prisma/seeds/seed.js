/**
 * ─── Master Seed Runner ───────────────────────────────────────────────────────
 *
 * Runs all billing plan seeds in order:
 *   1. Recurring (free + monthly + annual)
 *   2. One-time (lifetime purchases)
 *   3. Usage (pure metered billing)
 *   4. Hybrid (base fee + metered usage)
 *
 * Usage:
 *   # Run all seeds:
 *   npx prisma db seed
 *
 *   # Run a specific seed type only:
 *   node prisma/seeds/seed.recurring.js
 *   node prisma/seeds/seed.one-time.js
 *   node prisma/seeds/seed.usage.js
 *   node prisma/seeds/seed.hybrid.js
 *
 * Schema lives in prisma/schema/ (multi-file): schema.prisma (core +
 * Session), billing.prisma (all Billing* models), and migrations/
 * (must be a sibling of schema.prisma, not at prisma/migrations/).
 *
 *   [prisma] (in package.json):
 *   "prisma": {
 *     "schema": "./prisma/schema",
 *     "seed": "node prisma/seeds/seed.js"
 *   }
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// ─── Inline plan definitions ──────────────────────────────────────────────────
// All 4 types combined so this file can run standalone without imports.
// When adding/editing plans, update the individual seed files AND this list.

const ALL_PLANS = [

  // ════════════════════════════════════════════════════════════════════════════
  // RECURRING (free + monthly + annual)
  // ════════════════════════════════════════════════════════════════════════════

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
  {
    id: "starter",
    name: "Starter",
    type: "recurring",
    interval: "EVERY_30_DAYS",
    price: 990,
    trialDays: 7,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "Essential features for new and growing stores. Includes a 7-day free trial.",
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
  {
    id: "pro",
    name: "Pro",
    type: "recurring",
    interval: "EVERY_30_DAYS",
    price: 2900,
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: true,
    description: "Everything you need to scale. Full analytics, priority support, and unlimited orders.",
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
  {
    id: "business",
    name: "Business",
    type: "recurring",
    interval: "EVERY_30_DAYS",
    price: 7900,
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "For high-volume stores and agencies. Unlimited everything, dedicated support, and full API access.",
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
  {
    id: "starter-annual",
    name: "Starter Annual",
    type: "recurring",
    interval: "ANNUAL",
    price: 9900,
    trialDays: 7,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "Starter plan billed annually — save 17% compared to monthly billing.",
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
  {
    id: "pro-annual",
    name: "Pro Annual",
    type: "recurring",
    interval: "ANNUAL",
    price: 27900,
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "Pro plan billed annually — save 20% compared to monthly billing.",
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
  {
    id: "business-annual",
    name: "Business Annual",
    type: "recurring",
    interval: "ANNUAL",
    price: 75900,
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "Business plan billed annually — save 20%. For high-volume stores committed to long-term growth.",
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

  // ════════════════════════════════════════════════════════════════════════════
  // ONE-TIME (lifetime purchases)
  // ════════════════════════════════════════════════════════════════════════════

  {
    id: "one-time-starter",
    name: "Starter Pack",
    type: "one_time",
    interval: "EVERY_30_DAYS",
    price: 1900,
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "A one-time purchase to unlock essential features forever.",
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
    ],
  },
  {
    id: "lifetime",
    name: "Lifetime Pro",
    type: "one_time",
    interval: "EVERY_30_DAYS",
    price: 4900,
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: true,
    description: "Pay once and get full Pro access forever. All future updates included.",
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
  {
    id: "lifetime-business",
    name: "Lifetime Business",
    type: "one_time",
    interval: "EVERY_30_DAYS",
    price: 14900,
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "One-time purchase for unlimited, enterprise-grade access forever.",
    billingNote: "One-time payment of $149 · No subscription · All future updates included",
    features: [
      { label: "Unlimited orders/month", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Priority support (1h response)", included: true },
      { label: "Unlimited staff accounts", included: true },
      { label: "API access (100k req/day)", included: true },
      { label: "Dedicated account manager", included: true },
      { label: "Custom integrations", included: true },
      { label: "All future Business updates (forever)", included: true },
    ],
  },
  {
    id: "agency-license",
    name: "Agency License",
    type: "one_time",
    interval: "EVERY_30_DAYS",
    price: 29900,
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "Unlimited installs across all your client stores under one payment.",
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

  // ════════════════════════════════════════════════════════════════════════════
  // USAGE (pure metered billing)
  // ════════════════════════════════════════════════════════════════════════════

  {
    id: "usage-micro",
    name: "Micro",
    type: "usage",
    interval: "EVERY_30_DAYS",
    price: 0,
    trialDays: 0,
    usageCapped: true,
    usageCap: 5000,
    usageTerms: "$0.05 per order processed · Billed monthly based on actual usage · Capped at $50/month",
    recommended: false,
    description: "Pay only for what you use — perfect for very small or seasonal stores. Never exceeds $50/month.",
    billingNote: "$0.05/order · $50/month max cap · No minimum charge",
    features: [
      { label: "Pay per order ($0.05 each)", included: true },
      { label: "No monthly minimum charge", included: true },
      { label: "Cap at $50/month (Shopify enforced)", included: true },
      { label: "Basic analytics dashboard", included: true },
      { label: "Email support (48h response)", included: true },
      { label: "1 staff account", included: true },
      { label: "Advanced analytics", included: false },
      { label: "API access", included: false },
    ],
  },
  {
    id: "usage-growth",
    name: "Growth",
    type: "usage",
    interval: "EVERY_30_DAYS",
    price: 0,
    trialDays: 0,
    usageCapped: true,
    usageCap: 20000,
    usageTerms: "$0.02 per order processed · Billed monthly based on actual usage · Capped at $200/month",
    recommended: true,
    description: "Grow without fixed costs. $0.02 per order, never more than $200/month.",
    billingNote: "$0.02/order · $200/month max cap · No minimum charge",
    features: [
      { label: "Pay per order ($0.02 each)", included: true },
      { label: "No monthly minimum charge", included: true },
      { label: "Cap at $200/month (Shopify enforced)", included: true },
      { label: "Advanced analytics dashboard", included: true },
      { label: "Priority email support (12h response)", included: true },
      { label: "5 staff accounts", included: true },
      { label: "CSV export", included: true },
      { label: "API access", included: false },
    ],
  },
  {
    id: "usage-scale",
    name: "Scale",
    type: "usage",
    interval: "EVERY_30_DAYS",
    price: 0,
    trialDays: 0,
    usageCapped: true,
    usageCap: 50000,
    usageTerms: "$0.01 per order processed · Billed monthly based on actual usage · Capped at $500/month",
    recommended: false,
    description: "For high-volume stores. Lowest per-order rate on any usage plan — $0.01/order, cap $500/month.",
    billingNote: "$0.01/order · $500/month max cap · No minimum charge",
    features: [
      { label: "Pay per order ($0.01 each — lowest rate)", included: true },
      { label: "No monthly minimum charge", included: true },
      { label: "Cap at $500/month (Shopify enforced)", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Priority support (4h response)", included: true },
      { label: "10 staff accounts", included: true },
      { label: "API access (10k req/day)", included: true },
      { label: "CSV + JSON export", included: true },
    ],
  },
  {
    id: "usage-enterprise",
    name: "Enterprise Usage",
    type: "usage",
    interval: "EVERY_30_DAYS",
    price: 0,
    trialDays: 0,
    usageCapped: true,
    usageCap: 200000,
    usageTerms: "$0.005 per API call or order · Billed monthly based on actual usage · Capped at $2,000/month",
    recommended: false,
    description: "Enterprise-grade usage billing. $0.005/call or order, cap $2,000/month.",
    billingNote: "$0.005/call or order · $2,000/month max cap · Dedicated support",
    features: [
      { label: "$0.005/call or order (lowest enterprise rate)", included: true },
      { label: "No monthly minimum charge", included: true },
      { label: "Cap at $2,000/month (Shopify enforced)", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Dedicated account manager", included: true },
      { label: "Unlimited staff accounts", included: true },
      { label: "API access (500k req/day)", included: true },
      { label: "SLA guarantee (99.9% uptime)", included: true },
    ],
  },

  // ════════════════════════════════════════════════════════════════════════════
  // HYBRID (base fee + metered usage)
  // Note: Shopify only supports EVERY_30_DAYS for hybrid plans
  // ════════════════════════════════════════════════════════════════════════════

  {
    id: "hybrid-starter",
    name: "Starter Plus",
    type: "hybrid",
    interval: "EVERY_30_DAYS",
    price: 990,
    trialDays: 7,
    usageCapped: true,
    usageCap: 10000,
    usageTerms: "$0.02 per order above 100 in a billing period · Capped at $100/month additional charges",
    recommended: false,
    description: "Low base fee covering first 100 orders, plus small usage charges for busy months.",
    billingNote: "$9.90/month base · First 100 orders included · $0.02/order after · 7-day trial",
    features: [
      { label: "First 100 orders/month included", included: true },
      { label: "$0.02/order above 100", included: true },
      { label: "Usage cap at $100/month extra", included: true },
      { label: "Basic analytics dashboard", included: true },
      { label: "Email support (24h response)", included: true },
      { label: "3 staff accounts", included: true },
      { label: "CSV export", included: true },
      { label: "API access", included: false },
    ],
  },
  {
    id: "hybrid-growth",
    name: "Growth Plus",
    type: "hybrid",
    interval: "EVERY_30_DAYS",
    price: 1900,
    trialDays: 7,
    usageCapped: true,
    usageCap: 30000,
    usageTerms: "$0.01 per order above 500 in a billing period · Capped at $300/month additional charges",
    recommended: true,
    description: "$19/month covers first 500 orders. Only $0.01/order after that. Total extra never exceeds $300/month.",
    billingNote: "$19/month base · First 500 orders included · $0.01/order after · 7-day trial",
    features: [
      { label: "First 500 orders/month included", included: true },
      { label: "$0.01/order above 500", included: true },
      { label: "Usage cap at $300/month extra", included: true },
      { label: "Advanced analytics + reports", included: true },
      { label: "Priority support (12h response)", included: true },
      { label: "5 staff accounts", included: true },
      { label: "CSV + JSON export", included: true },
      { label: "API access", included: false },
    ],
  },
  {
    id: "hybrid-pro",
    name: "Scale Plus",
    type: "hybrid",
    interval: "EVERY_30_DAYS",
    price: 4900,
    trialDays: 14,
    usageCapped: true,
    usageCap: 50000,
    usageTerms: "$0.005 per order above 2,000 in a billing period · Capped at $500/month additional charges",
    recommended: false,
    description: "$49/month base covers 2,000 orders. $0.005/order above that, capped at $500 extra.",
    billingNote: "$49/month base · First 2,000 orders included · $0.005/order after · 14-day trial",
    features: [
      { label: "First 2,000 orders/month included", included: true },
      { label: "$0.005/order above 2,000", included: true },
      { label: "Usage cap at $500/month extra", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Priority support (4h response)", included: true },
      { label: "10 staff accounts", included: true },
      { label: "API access (10k req/day)", included: true },
      { label: "Webhook integrations", included: true },
    ],
  },
  {
    id: "hybrid-enterprise",
    name: "Enterprise Plus",
    type: "hybrid",
    interval: "EVERY_30_DAYS",
    price: 19900,
    trialDays: 14,
    usageCapped: true,
    usageCap: 200000,
    usageTerms: "$0.001 per API call or order above 20,000 in a billing period · Capped at $2,000/month additional charges",
    recommended: false,
    description: "$199/month base covers 20,000 orders. Ultra-low $0.001/call above that, capped at $2,000 extra.",
    billingNote: "$199/month base · 20,000 orders included · $0.001/call after · 14-day trial",
    features: [
      { label: "First 20,000 orders/month included", included: true },
      { label: "$0.001/call or order above 20,000", included: true },
      { label: "Usage cap at $2,000/month extra", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Dedicated account manager", included: true },
      { label: "Unlimited staff accounts", included: true },
      { label: "API access (500k req/day)", included: true },
      { label: "SLA guarantee (99.9% uptime)", included: true },
    ],
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TYPE_LABEL = {
  free:      "🆓 Free     ",
  recurring: "🔄 Recurring",
  one_time:  "1️⃣  One-time ",
  usage:     "📊 Usage    ",
  hybrid:    "⚡ Hybrid   ",
};

function formatPrice(plan) {
  if (plan.price === 0 && !plan.usageCapped) return "Free";
  if (plan.type === "one_time") return `$${(plan.price / 100).toFixed(2)} once`;
  if (plan.type === "usage") return `Metered (cap $${(plan.usageCap / 100).toFixed(0)}/mo)`;
  const base = `$${(plan.price / 100).toFixed(2)}`;
  const suffix = plan.interval === "ANNUAL" ? "/yr" : "/mo";
  const usage = plan.usageCap ? ` + usage (cap $${(plan.usageCap / 100).toFixed(0)}/mo)` : "";
  return `${base}${suffix}${usage}`;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🌱  Starting full billing seed...\n");
  console.log(`  Seeding ${ALL_PLANS.length} plans across 5 types.\n`);

  const grouped = { free: [], recurring: [], one_time: [], usage: [], hybrid: [] };
  for (const plan of ALL_PLANS) grouped[plan.type]?.push(plan);

  for (const [index, plan] of ALL_PLANS.entries()) {
    const data = {
      name: plan.name,
      interval: plan.interval,
      price: plan.price,
      currency: "USD",
      trialDays: plan.trialDays ?? 0,
      usageCapped: plan.usageCapped ?? false,
      usageCap: plan.usageCap ?? null,
      isActive: true,
      sortOrder: index,
      metadata: {
        type: plan.type,
        recommended: plan.recommended ?? false,
        description: plan.description ?? "",
        billingNote: plan.billingNote ?? "",
        usageTerms: plan.usageTerms ?? null,
        features: plan.features ?? [],
      },
    };

    await prisma.billingPlan.upsert({
      where: { id: plan.id },
      update: data,
      create: { id: plan.id, ...data },
    });

    const label = TYPE_LABEL[plan.type] ?? plan.type;
    console.log(
      `  ✓  ${label}  [${plan.id.padEnd(18)}]  ${plan.name.padEnd(22)}  ${formatPrice(plan)}${plan.recommended ? "  ★" : ""}`
    );
  }

  // Deactivate any plans in DB NOT in this seed
  const allIds = ALL_PLANS.map((p) => p.id);
  const stale = await prisma.billingPlan.updateMany({
    where: { id: { notIn: allIds }, isActive: true },
    data: { isActive: false },
  });
  if (stale.count > 0) {
    console.log(`\n  ⚠️   Deactivated ${stale.count} stale plan(s) not in current seed`);
  }

  // Summary per type
  console.log("\n  ─── Summary ──────────────────────────────────────");
  for (const [type, plans] of Object.entries(grouped)) {
    if (plans.length === 0) continue;
    console.log(`  ${TYPE_LABEL[type]}  ${plans.length} plan(s)`);
  }

  const total = await prisma.billingPlan.count({ where: { isActive: true } });
  console.log(`\n✅  Done — ${total} active plan(s) in database.\n`);
}

main()
  .catch((err) => {
    console.error("\n❌  Seed failed:\n", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
